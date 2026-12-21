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
const {
  PermissionFlagsBits,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
  UserSelectMenuBuilder,
} = require('discord.js');
const modService = require('../services/moderationService');
const ticketService = require('../services/ticketService');
const { toggleRoleForMember } = require('../services/rolePanelService');
const { Suggestion, buildSuggestionEmbed, buildSuggestionButtons } = require('../services/suggestionService');
const { Poll, buildPollEmbed, buildPollButtons } = require('../services/pollService');
const { Giveaway, buildGiveawayEmbed, buildGiveawayButtons } = require('../services/giveawayService');
const { resolveTargetVC } = require('../services/joinToCreateService');
const { toV2MessagePayload } = require('../utils/v2ComponentBuilder');
const verificationService = require('../services/verificationService');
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

  // ── VERIFICATION buttons ──────────────────────────────────
  if (action === 'verify') {
    const sub = parts[2];
    const GuildSettings = require('../models/GuildSettings');
    const gs = await GuildSettings.forGuild(guild.id);
    const v = gs.verification || {};

    if (!v.enabled) {
      return interaction.reply({ embeds: [errorEmbed('Verification Disabled', 'Verification is currently disabled on this server.')], ephemeral: true });
    }

    const member = await guild.members.fetch(user.id).catch(() => null);
    if (!member) return interaction.reply({ embeds: [errorEmbed('Error', 'Could not resolve your membership.')], ephemeral: true });

    if (sub === 'modal') {
      const modal = new ModalBuilder()
        .setCustomId('friday_verifymodal_captcha')
        .setTitle('Enter Captcha Code')
        .addComponents(
          new ActionRowBuilder().addComponents(
            new TextInputBuilder().setCustomId('verify_code').setLabel('Type the characters shown in the image').setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(16)
          )
        );
      return interaction.showModal(modal);
    }

    if (sub === 'start') {
      if (v.type === 'button') {
        await interaction.deferReply({ ephemeral: true });
        await verificationService.completeVerification(member);
        return interaction.editReply({ embeds: [successEmbed('Verified!', '✅ You have been verified and unlocked access to the server.')] });
      }

      if (v.type === 'allowlist') {
        if ((v.allowlist || []).includes(user.id)) {
          await interaction.deferReply({ ephemeral: true });
          await verificationService.completeVerification(member);
          return interaction.editReply({ embeds: [successEmbed('Verified!', '✅ You are on the allowlist and have been verified.')] });
        }
        await GuildSettings.updateOne({ guildId: guild.id }, { $inc: { 'verification.stats.totalBlocked': 1 } });
        return interaction.reply({ embeds: [errorEmbed('Allowlist Required', 'You are not on this server\'s verification allowlist. Contact staff for access.')], ephemeral: true });
      }

      if (v.type === 'passcode') {
        const modal = new ModalBuilder()
          .setCustomId('friday_verifymodal_passcode')
          .setTitle('Server Passcode Verification')
          .addComponents(
            new ActionRowBuilder().addComponents(
              new TextInputBuilder().setCustomId('verify_code').setLabel('Enter the server passcode').setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(64)
            )
          );
        return interaction.showModal(modal);
      }

      // captcha | adaptive | webcheck
      await interaction.deferReply({ ephemeral: true });
      const challenge = await verificationService.createCaptchaChallenge(guild, user.id);
      const { EmbedBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
      const embed = new EmbedBuilder()
        .setTitle('🔐 Complete Captcha Verification')
        .setDescription(
          `Type the characters shown in the image below.\n` +
          `• **Timeout:** ${challenge.timeoutSec}s\n` +
          `• **Case Sensitive:** ${v.captcha?.sensitive ? 'Yes' : 'No'}`
        )
        .setImage('attachment://captcha.png');

      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId('friday_verify_modal').setLabel('Enter Code').setEmoji('⌨️').setStyle(ButtonStyle.Primary),
        new ButtonBuilder().setCustomId('friday_verify_start').setLabel('New Captcha').setEmoji('🔄').setStyle(ButtonStyle.Secondary)
      );

      return interaction.editReply({ embeds: [embed], components: [row], files: [challenge.attachment] });
    }
  }

  // ── TICKET buttons ────────────────────────────────────────
  if (action === 'ticket') {
    const sub = parts[2];
    const GuildSettings = require('../models/GuildSettings');
    const Ticket = require('../models/Ticket');

    if (sub === 'create') {
      const gs = await GuildSettings.forGuild(guild.id);
      if (gs.tickets?.requireModal !== false) {
        const modal = new ModalBuilder()
          .setCustomId('friday_ticketmodal_General Support')
          .setTitle('Open a Support Ticket')
          .addComponents(
            new ActionRowBuilder().addComponents(
              new TextInputBuilder()
                .setCustomId('ticket_topic')
                .setLabel('Briefly describe your issue or request')
                .setStyle(TextInputStyle.Paragraph)
                .setMinLength(3)
                .setMaxLength(500)
                .setRequired(true)
            )
          );
        return interaction.showModal(modal);
      }
      await interaction.deferReply({ ephemeral: true });
      const res = await ticketService.createTicket(guild, user);
      if (res.error) return interaction.editReply({ embeds: [errorEmbed('Ticket Error', res.error)] });
      return interaction.editReply({ embeds: [successEmbed('Ticket Created', `Your ticket has been opened: <#${res.channel.id}>.`)] });
    }

    if (sub === 'claim') {
      const res = await ticketService.claimTicket(interaction.channel, user);
      if (res.error) return interaction.reply({ embeds: [errorEmbed('Cannot Claim', res.error)], ephemeral: true });
      await interaction.message.edit(ticketService.buildTicketControlCard(res.ticket, guild)).catch(() => {});
      return interaction.reply({ embeds: [successEmbed('Ticket Claimed', `This ticket has been claimed by <@${user.id}>.`)] });
    }

    if (sub === 'unclaim') {
      const res = await ticketService.unclaimTicket(interaction.channel, user);
      if (res.error) return interaction.reply({ embeds: [errorEmbed('Cannot Unclaim', res.error)], ephemeral: true });
      await interaction.message.edit(ticketService.buildTicketControlCard(res.ticket, guild)).catch(() => {});
      return interaction.reply({ embeds: [infoEmbed('Ticket Unclaimed', `<@${user.id}> released this ticket.`)] });
    }

    if (sub === 'close') {
      await interaction.deferReply({ ephemeral: true });
      const res = await ticketService.archiveTicket(interaction.channel, user);
      if (res.error) return interaction.editReply({ embeds: [errorEmbed('Error', res.error)] });
      return interaction.editReply({ embeds: [successEmbed('Ticket Archived', 'Ticket locked and archived.')] });
    }

    if (sub === 'reopen') {
      const res = await ticketService.reopenTicket(interaction.channel, user);
      if (res.error) return interaction.reply({ embeds: [errorEmbed('Error', res.error)], ephemeral: true });
      return interaction.reply({ embeds: [successEmbed('Ticket Reopened', 'Ticket access restored.')], ephemeral: true });
    }

    if (sub === 'delete') {
      await interaction.reply({ embeds: [infoEmbed('Deleting Ticket', 'Generating HTML transcript and deleting channel in 4 seconds…')] });
      const res = await ticketService.deleteTicket(interaction.channel, user);
      if (res.error) return interaction.followUp({ embeds: [errorEmbed('Error', res.error)], ephemeral: true });
      return;
    }

    if (sub === 'transcript') {
      await interaction.deferReply();
      const ticket = await Ticket.findOne({ channelId: interaction.channelId });
      if (!ticket) return interaction.editReply({ embeds: [errorEmbed('Error', 'Not a ticket channel.')] });
      const file = await ticketService.generateHtmlTranscript(interaction.channel, ticket);
      return interaction.editReply({
        embeds: [successEmbed('📄 HTML Transcript Generated', 'Download the attached `.html` file to view the full conversation.')],
        files: [file],
      });
    }

    if (sub === 'users') {
      const userMenu = new UserSelectMenuBuilder()
        .setCustomId(`friday_ticketusers_${interaction.channelId}`)
        .setPlaceholder('Select a user to add or remove from this ticket…')
        .setMinValues(1)
        .setMaxValues(1);
      return interaction.reply({
        embeds: [infoEmbed('👤 Manage Ticket Users', 'Select a member below to toggle their access to this ticket:')],
        components: [new ActionRowBuilder().addComponents(userMenu)],
        ephemeral: true,
      });
    }

    if (sub === 'rate') {
      const score = Number.parseInt(parts[3], 10);
      const ticketId = parts[4];
      await Ticket.findByIdAndUpdate(ticketId, { $set: { rating: score } }).catch(() => {});
      return interaction.update({
        embeds: [successEmbed('Thank You!', `You rated our support **${score} ⭐**. We appreciate your feedback!`)],
        components: [],
      });
    }
  }

  // ── BUTTON ROLES / ROLE PANEL ─────────────────────────────
  if (action === 'rolebtn') {
    const roleId = parts[3];
    const member = await guild.members.fetch(user.id).catch(() => null);
    if (!member) {
      return interaction.reply({ embeds: [errorEmbed('Error', 'Could not resolve your membership.')], ephemeral: true });
    }
    const res = await toggleRoleForMember(member, roleId);
    if (res.error) {
      return interaction.reply({ embeds: [errorEmbed('Role Error', res.error)], ephemeral: true });
    }
    return interaction.reply({
      embeds: [successEmbed(res.added ? 'Role Added' : 'Role Removed', `${res.added ? 'Added' : 'Removed'} <@&${roleId}>.`)],
      ephemeral: true,
    });
  }

  // ── SUGGESTIONS voting ────────────────────────────────────
  if (action === 'suggest') {
    const voteType = parts[2]; // up | down
    const suggestionId = Number.parseInt(parts[3], 10);
    const suggestion = await Suggestion.findOne({ guildId: guild.id, suggestionId });
    if (!suggestion) {
      return interaction.reply({ embeds: [errorEmbed('Not Found', 'Suggestion not found.')], ephemeral: true });
    }

    const upSet = new Set(suggestion.upvotes);
    const downSet = new Set(suggestion.downvotes);

    if (voteType === 'up') {
      if (upSet.has(user.id)) upSet.delete(user.id);
      else {
        upSet.add(user.id);
        downSet.delete(user.id);
      }
    } else {
      if (downSet.has(user.id)) downSet.delete(user.id);
      else {
        downSet.add(user.id);
        upSet.delete(user.id);
      }
    }

    suggestion.upvotes = [...upSet];
    suggestion.downvotes = [...downSet];
    await suggestion.save();

    const author = await client.users.fetch(suggestion.authorId).catch(() => null);
    return interaction.update({
      embeds: [buildSuggestionEmbed(suggestion, author)],
      components: buildSuggestionButtons(suggestion),
    });
  }

  // ── POLL voting ───────────────────────────────────────────
  if (action === 'poll') {
    const optIndex = Number.parseInt(parts[3], 10);
    const poll = await Poll.findOne({ messageId: interaction.message.id });
    if (!poll || poll.ended) {
      return interaction.reply({ embeds: [errorEmbed('Poll Ended', 'This poll is no longer accepting votes.')], ephemeral: true });
    }
    if (Number.isNaN(optIndex) || !poll.options[optIndex]) return;

    const alreadyVoted = poll.options[optIndex].votes.includes(user.id);
    if (!poll.allowMultiple) {
      for (const opt of poll.options) {
        opt.votes = opt.votes.filter(id => id !== user.id);
      }
    }
    if (alreadyVoted) {
      poll.options[optIndex].votes = poll.options[optIndex].votes.filter(id => id !== user.id);
    } else {
      poll.options[optIndex].votes.push(user.id);
    }

    await poll.save();
    return interaction.update({
      embeds: [buildPollEmbed(poll)],
      components: buildPollButtons(poll),
    });
  }

  // ── GIVEAWAY entry ────────────────────────────────────────
  if (action === 'giveaway') {
    const giveawayId = parts[3];
    const giveaway = await Giveaway.findById(giveawayId);
    if (!giveaway || giveaway.ended) {
      return interaction.reply({ embeds: [errorEmbed('Giveaway Ended', 'This giveaway has already ended.')], ephemeral: true });
    }

    const idx = giveaway.entries.indexOf(user.id);
    let joined = false;
    if (idx === -1) {
      giveaway.entries.push(user.id);
      joined = true;
    } else {
      giveaway.entries.splice(idx, 1);
    }
    await giveaway.save();

    await interaction.message.edit(toV2MessagePayload({
      embeds: [buildGiveawayEmbed(giveaway)],
      components: buildGiveawayButtons(giveaway),
    })).catch(() => {});

    return interaction.reply({
      embeds: [infoEmbed(joined ? 'Entered Giveaway' : 'Left Giveaway', joined ? '🎉 You have been entered into the giveaway!' : 'You have been removed from the giveaway.')],
      ephemeral: true,
    });
  }

  // ── JOIN-TO-CREATE VC controls (16-button interface) ──────
  if (action === 'jtc') {
    const sub = parts[2];
    const resolved = await resolveTargetVC(interaction, parts[3] || null);
    if (resolved.error) {
      return interaction.reply({ embeds: [errorEmbed('Voice Channel', resolved.error)], ephemeral: true });
    }
    const { tempDoc, vc, channelId } = resolved;

    if (sub === 'claim') {
      if (vc.members.has(tempDoc.ownerId)) {
        return interaction.reply({ embeds: [errorEmbed('Owner Present', `The current owner <@${tempDoc.ownerId}> is still in the channel.`)], ephemeral: true });
      }
      tempDoc.ownerId = user.id;
      await tempDoc.save();
      await vc.permissionOverwrites.edit(user.id, {
        ManageChannels: true, MoveMembers: true, Connect: true, ViewChannel: true, Speak: true,
      }).catch(() => {});
      return interaction.reply({ embeds: [successEmbed('Channel Claimed', `You are now the owner of **${vc.name}**.`)], ephemeral: true });
    }

    if (tempDoc.ownerId !== user.id) {
      return interaction.reply({ embeds: [errorEmbed('Owner Only', 'Only the channel owner can use these controls.')], ephemeral: true });
    }

    if (sub === 'lock') {
      await vc.permissionOverwrites.edit(guild.roles.everyone.id, { Connect: false });
      return interaction.reply({ embeds: [successEmbed('Channel Locked', '🔒 Voice channel is now locked.')], ephemeral: true });
    }
    if (sub === 'unlock') {
      await vc.permissionOverwrites.edit(guild.roles.everyone.id, { Connect: null });
      return interaction.reply({ embeds: [successEmbed('Channel Unlocked', '🔓 Voice channel is now unlocked.')], ephemeral: true });
    }
    if (sub === 'hide') {
      await vc.permissionOverwrites.edit(guild.roles.everyone.id, { ViewChannel: false });
      return interaction.reply({ embeds: [successEmbed('Channel Hidden', '🙈 Voice channel is now hidden from `@everyone`.')], ephemeral: true });
    }
    if (sub === 'unhide') {
      await vc.permissionOverwrites.edit(guild.roles.everyone.id, { ViewChannel: null });
      return interaction.reply({ embeds: [successEmbed('Channel Visible', '👁️ Voice channel is now visible to `@everyone`.')], ephemeral: true });
    }

    if (sub === 'chat') {
      const nextLocked = !tempDoc.chatLocked;
      tempDoc.chatLocked = nextLocked;
      await tempDoc.save();
      await vc.permissionOverwrites.edit(guild.roles.everyone.id, { SendMessages: nextLocked ? false : null });
      return interaction.reply({
        embeds: [successEmbed('VC Chat Updated', nextLocked ? '💬 Text chat in this VC is now **locked**.' : '💬 Text chat in this VC is now **unlocked**.')],
        ephemeral: true,
      });
    }

    if (sub === 'waiting') {
      const nextWaiting = !tempDoc.waitingMode;
      tempDoc.waitingMode = nextWaiting;
      await tempDoc.save();
      await vc.permissionOverwrites.edit(guild.roles.everyone.id, { Speak: nextWaiting ? false : null });
      const cleanName = vc.name.replace(/^\[Waiting\]\s*/i, '');
      await vc.setName(nextWaiting ? `[Waiting] ${cleanName}`.slice(0, 95) : cleanName).catch(() => {});
      return interaction.reply({
        embeds: [successEmbed('Waiting Mode', nextWaiting ? '⏳ Waiting mode **enabled** (new joiners cannot speak until permitted).' : '⏳ Waiting mode **disabled**.')],
        ephemeral: true,
      });
    }

    if (sub === 'rename') {
      const modal = new ModalBuilder()
        .setCustomId(`friday_jtcmodal_rename_${channelId}`)
        .setTitle('Rename Voice Channel')
        .addComponents(
          new ActionRowBuilder().addComponents(
            new TextInputBuilder().setCustomId('vc_name').setLabel('New Channel Name').setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(95)
          )
        );
      return interaction.showModal(modal);
    }

    if (sub === 'limit') {
      const modal = new ModalBuilder()
        .setCustomId(`friday_jtcmodal_limit_${channelId}`)
        .setTitle('Set Voice User Limit')
        .addComponents(
          new ActionRowBuilder().addComponents(
            new TextInputBuilder().setCustomId('vc_limit').setLabel('User limit (0 = unlimited, max 99)').setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(2)
          )
        );
      return interaction.showModal(modal);
    }

    if (sub === 'bitrate') {
      const maxKbps = Math.floor((guild.maximumBitrate || 96000) / 1000);
      const modal = new ModalBuilder()
        .setCustomId(`friday_jtcmodal_bitrate_${channelId}`)
        .setTitle('Set Voice Bitrate')
        .addComponents(
          new ActionRowBuilder().addComponents(
            new TextInputBuilder().setCustomId('vc_bitrate').setLabel(`Bitrate in kbps (8 to ${maxKbps})`).setStyle(TextInputStyle.Short).setPlaceholder('64').setRequired(true).setMaxLength(3)
          )
        );
      return interaction.showModal(modal);
    }

    if (sub === 'region') {
      const regions = [
        ['Automatic', 'auto'], ['US East', 'us-east'], ['US West', 'us-west'],
        ['EU Central', 'eu-central'], ['EU West', 'eu-west'], ['Singapore', 'singapore'],
        ['India', 'india'], ['Japan', 'japan'], ['Sydney', 'sydney'], ['Brazil', 'brazil'],
      ];
      const menu = new StringSelectMenuBuilder()
        .setCustomId(`friday_jtcregion_${channelId}`)
        .setPlaceholder('Select voice region…')
        .addOptions(regions.map(([label, value]) => new StringSelectMenuOptionBuilder().setLabel(label).setValue(value)));
      return interaction.reply({
        embeds: [infoEmbed('Voice Region', 'Choose a voice server region for your channel:')],
        components: [new ActionRowBuilder().addComponents(menu)],
        ephemeral: true,
      });
    }

    if (sub === 'template') {
      const templates = [
        ['🎮 Gaming (5)', 'gaming', 'Gaming preset, 5-user limit'],
        ['🎵 Chill / Music (0)', 'chill', 'Unlimited users'],
        ['🔒 Duo (2)', 'duo', 'Private 2-user room'],
        ['🎙️ Stream / Podcast (4)', 'stream', '4-user limit'],
        ['📚 Study Room (10)', 'study', 'Quiet 10-user limit'],
      ];
      const menu = new StringSelectMenuBuilder()
        .setCustomId(`friday_jtctemplate_${channelId}`)
        .setPlaceholder('Choose a VC template…')
        .addOptions(templates.map(([label, value, desc]) =>
          new StringSelectMenuOptionBuilder().setLabel(label).setValue(value).setDescription(desc)
        ));
      return interaction.reply({
        embeds: [infoEmbed('VC Templates', 'Select a quick preset to apply name & user limit:')],
        components: [new ActionRowBuilder().addComponents(menu)],
        ephemeral: true,
      });
    }

    if (sub === 'invite' || sub === 'ban' || sub === 'permit' || sub === 'transfer') {
      const titles = {
        invite: '📩 Invite User to VC',
        ban: '🚫 Ban User from VC',
        permit: '✅ Permit User in VC',
        transfer: '🔄 Transfer VC Ownership',
      };
      const userMenu = new UserSelectMenuBuilder()
        .setCustomId(`friday_jtcuser_${sub}_${channelId}`)
        .setPlaceholder('Select a member…')
        .setMinValues(1)
        .setMaxValues(1);

      let extra = '';
      if (sub === 'invite') {
        const inv = await vc.createInvite({ maxAge: 300, maxUses: 5 }).catch(() => null);
        if (inv) extra = `\n\n**Direct Invite Link (5m):** ${inv.url}`;
      }

      return interaction.reply({
        embeds: [infoEmbed(titles[sub], `Select a member below.${extra}`)],
        components: [new ActionRowBuilder().addComponents(userMenu)],
        ephemeral: true,
      });
    }
  }

  // ── PAGINATION buttons ────────────────────────────────────
  if (action === 'page') {
    const scope = parts[2];
    const targetPage = Number.parseInt(parts[3], 10) || 0;
    if (scope === 'botservers') {
      const { buildServerListPayload } = require('../commands/developer/botservers');
      return interaction.update(buildServerListPayload(client, targetPage));
    }
    if (scope === 'invites') {
      const { buildInviteLeaderboardPayload } = require('../commands/community/invites');
      const payload = await buildInviteLeaderboardPayload(guild, targetPage);
      return interaction.update(payload);
    }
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