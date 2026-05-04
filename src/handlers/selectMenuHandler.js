// ─────────────────────────────────────────────────────────────
//  src/handlers/selectMenuHandler.js  —  Select Menu Router
//
//  Handles StringSelectMenu interactions originating from
//  F.R.I.D.A.Y's moderation flows.  Currently the primary
//  use-case is the "Reason Preset" select menu that appears
//  during multi-step moderation confirmation flows, allowing
//  moderators to pick a reason from a pre-defined list rather
//  than typing it out every time.
//
//  CUSTOM ID PROTOCOL (mirrors buttonHandler.js)
//  ─────────────────────────────────────────────
//    friday_reason_<pendingKey>    ← moderator chose a preset reason
//    friday_duration_<pendingKey>  ← moderator chose a duration preset
// ─────────────────────────────────────────────────────────────

const { infoEmbed, errorEmbed, confirmationEmbed } = require('../utils/embedBuilder');
const { buildConfirmationComponents }              = require('../utils/componentBuilder');

async function handleSelectMenu(interaction, client) {
  const { customId } = interaction;
  if (!customId.startsWith('friday_')) return;

  const [, action, pendingKey] = customId.split('_');

  // ── Reason preset selection ───────────────────────────────
  if (action === 'reason') {
    const pending = client.pendingActions?.get(pendingKey);
    if (!pending) {
      return interaction.update({
        embeds:     [errorEmbed('Expired', 'This session has expired. Please run the command again.')],
        components: [],
      });
    }

    // Update the stored pending action with the chosen preset reason.
    const selectedReason = interaction.values[0];
    pending.reason = selectedReason === 'Other (specify)' ? pending.reason : selectedReason;
    client.pendingActions.set(pendingKey, pending);

    // Rebuild the confirmation embed with the updated reason.
    const embed      = confirmationEmbed({ type: pending.type, target: pending.target, reason: pending.reason, duration: pending.duration });
    const components = buildConfirmationComponents(pendingKey);

    return interaction.update({ embeds: [embed], components });
  }
}

module.exports = { handleSelectMenu };