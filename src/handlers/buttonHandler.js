// ─────────────────────────────────────────────────────────────
//  src/handlers/buttonHandler.js  —  Button Interaction Router
//
//  When a moderator clicks a Confirm, Cancel, or Appeal button,
//  Discord fires an interactionCreate event that routes here.
//
//  CUSTOM ID PROTOCOL
//  ──────────────────
//  Every button created by F.R.I.D.A.Y follows a namespaced
//  customId format:
//
//    friday_<action>_<originalInteractionId>
//
//  Examples:
//    friday_confirm_1234567890          ← "Yes, execute this action"
//    friday_cancel_1234567890           ← "Never mind"
//    friday_appeal_1234567890           ← "Open appeal modal"
//
//  The originalInteractionId links the button back to the
//  pending action stored in client.pendingActions (a Map).
//  This is how we remember "what was the moderator about to
//  do?" without storing it in the database or re-querying Discord.
//
//  Why a Map on the client?
//  The Map is in-process memory — it is fast (no DB round trip)
//  and the TTL is naturally bounded by interaction token expiry
//  (15 minutes).  We clean up entries when they are consumed
//  so the Map never grows unboundedly.
// ─────────────────────────────────────────────────────────────

const { isModerator, canActOn, botHasPermission } = require('../utils/permissions');
const { PermissionFlagsBits } = require('discord.js');
const modService = require('../services/moderationService');
const {
  modActionEmbed,
  errorEmbed,
  successEmbed,
  infoEmbed,
} = require('../utils/embedBuilder');

/**
 * Main button handler.  Called by interactionCreate.js whenever
 * interaction.isButton() is true.
 */
async function handleButton(interaction, client) {
  const { customId, guild, user } = interaction;

  // We only handle our own namespaced buttons.
  // Ignore anything from other bots or future third-party integrations.
  if (!customId.startsWith('friday_')) return;

  const parts = customId.split('_');
  // parts[0] = 'friday', parts[1] = action, parts[2] = interactionId
  const action        = parts[1];
  const pendingKey    = parts[2];

  // ── CANCEL button ─────────────────────────────────────────
  if (action === 'cancel') {
    client.pendingActions?.delete(pendingKey);
    return interaction.update({
      embeds:     [infoEmbed('Action Cancelled', 'The moderation action was cancelled. No changes were made.')],
      components: [],   // remove all buttons so they can't be clicked again
    });
  }

  // ── CONFIRM button ────────────────────────────────────────
  if (action === 'confirm') {
    const pending = client.pendingActions?.get(pendingKey);

    if (!pending) {
      // The pending action expired (>15 min) or the bot restarted.
      return interaction.update({
        embeds:     [errorEmbed('Action Expired', 'This confirmation has expired. Please run the command again.')],
        components: [],
      });
    }

    // Security: only the original moderator can confirm.
    if (pending.moderatorId !== user.id) {
      return interaction.reply({
        embeds:    [errorEmbed('Not Yours', 'Only the moderator who initiated this action can confirm it.')],
        ephemeral: true,
      });
    }

    // Defer the update so Discord sees a response within 3 seconds
    // while we do async DB work and API calls.
    await interaction.deferUpdate();

    // Re-validate permissions at execution time (they may have
    // changed since the command was first invoked).
    const moderatorMember = await guild.members.fetch(user.id).catch(() => null);
    if (!moderatorMember) {
      return interaction.editReply({
        embeds:     [errorEmbed('Permission Error', 'Could not verify your permissions.')],
        components: [],
      });
    }

    const modCheck = await isModerator(moderatorMember);
    if (!modCheck.allowed) {
      return interaction.editReply({
        embeds:     [errorEmbed('Permission Denied', modCheck.reason)],
        components: [],
      });
    }

    // Execute the stored moderation action.
    const result = await executePendingAction(pending, guild, user, client);
    client.pendingActions.delete(pendingKey);

    if (!result.success) {
      return interaction.editReply({
        embeds:     [errorEmbed('Action Failed', result.error ?? 'An unknown error occurred.')],
        components: [],
      });
    }

    return interaction.editReply({
      embeds:     [modActionEmbed({
        type:      result.infraction.type,
        target:    pending.target,
        moderator: user,
        reason:    pending.reason,
        duration:  pending.duration ?? null,
        caseId:    result.infraction.caseId,
      })],
      components: [],   // remove confirm/cancel buttons after execution
    });
  }

  // ── APPEAL button ─────────────────────────────────────────
  if (action === 'appeal') {
    // Future: open an appeal modal or link to an external form.
    // For now, inform the user that the feature is in progress.
    return interaction.reply({
      embeds: [infoEmbed(
        'Appeal System',
        'To appeal this decision, please contact a server administrator directly or use the server\'s appeal form if one is configured.\n\nA full in-bot appeal system is coming in a future update.'
      )],
      ephemeral: true,
    });
  }
}

// ── Internal: dispatch the right service call ─────────────────
//
// The pending action object was built by a command and stored
// in client.pendingActions.  This function reads its `type`
// field and calls the appropriate service function.
async function executePendingAction(pending, guild, moderator, client) {
  const { type, target, reason, duration } = pending;
  const shared = { guild, target, moderator, reason, client };

  switch (type) {
    case 'BAN':
    case 'TEMPBAN':
      return modService.ban({ ...shared, duration, deleteMessages: pending.deleteMessages ?? 0 });
    case 'KICK':
      return modService.kick(shared);
    case 'MUTE':
      return modService.mute({ ...shared, duration });
    case 'UNMUTE':
      return modService.unmute(shared);
    case 'WARN':
      return modService.warn(shared);
    default:
      return { success: false, error: `Unknown action type: ${type}` };
  }
}

module.exports = { handleButton };