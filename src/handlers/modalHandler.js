// ─────────────────────────────────────────────────────────────
//  src/handlers/modalHandler.js  —  Modal Submit Handler
//
//  When a moderator clicks "Custom Reason" or needs to enter
//  a specific duration, F.R.I.D.A.Y presents a Discord Modal
//  (a popup text-input dialog).  When they submit it, the
//  interaction routes here.
//
//  Modals are ideal for free-form text because they:
//    • Give the user a dedicated, distraction-free input area
//    • Support multi-line input (for detailed reasons / notes)
//    • Are validated client-side before submission (min length)
//    • Don't clutter the channel with follow-up prompts
//
//  CUSTOM ID PROTOCOL
//  ──────────────────
//    friday_customreason_<pendingKey>  ← moderator typed a custom reason
//    friday_customduration_<pendingKey> ← moderator typed a custom duration
// ─────────────────────────────────────────────────────────────

const ms                          = require('ms');
const { errorEmbed, successEmbed, confirmationEmbed } = require('../utils/embedBuilder');
const { buildConfirmationComponents }  = require('../utils/componentBuilder');
const { TempVoiceChannel }             = require('../services/joinToCreateService');
const ticketService                    = require('../services/ticketService');

async function handleModal(interaction, client) {
  const { customId } = interaction;
  if (!customId.startsWith('friday_')) return;

  const parts = customId.split('_');
  const action = parts[1];
  const pendingKey = parts[2];

  // ── Ticket Intake Modal ───────────────────────────────────
  if (action === 'ticketmodal') {
    await interaction.deferReply({ ephemeral: true });
    const categoryName = parts.slice(2).join('_') || 'General Support';
    const topic = interaction.fields.getTextInputValue('ticket_topic').trim();
    const res = await ticketService.createTicket(interaction.guild, interaction.user, topic, categoryName);
    if (res.error) return interaction.editReply({ embeds: [errorEmbed('Ticket Error', res.error)] });
    return interaction.editReply({ embeds: [successEmbed('Ticket Created', `Your ticket has been opened: <#${res.channel.id}>.`)] });
  }

  // ── Join-to-Create VC Modals ──────────────────────────────
  if (action === 'jtcmodal') {
    const sub = parts[2];
    const channelId = parts[3];
    const tempDoc = await TempVoiceChannel.findOne({ channelId }).lean();
    if (!tempDoc || tempDoc.ownerId !== interaction.user.id) {
      return interaction.reply({
        embeds: [errorEmbed('Permission Denied', 'Only the voice channel owner can modify this channel.')],
        ephemeral: true,
      });
    }

    const vc = interaction.guild?.channels.cache.get(channelId);
    if (!vc) {
      return interaction.reply({ embeds: [errorEmbed('Not Found', 'Voice channel no longer exists.')], ephemeral: true });
    }

    if (sub === 'rename') {
      const name = interaction.fields.getTextInputValue('vc_name').trim().slice(0, 95);
      await vc.setName(name);
      return interaction.reply({ embeds: [successEmbed('VC Renamed', `Channel renamed to **${name}**.`)], ephemeral: true });
    }

    if (sub === 'limit') {
      const raw = interaction.fields.getTextInputValue('vc_limit').trim();
      const limit = Number.parseInt(raw, 10);
      if (Number.isNaN(limit) || limit < 0 || limit > 99) {
        return interaction.reply({ embeds: [errorEmbed('Invalid Limit', 'Enter a number between `0` (unlimited) and `99`.')], ephemeral: true });
      }
      await vc.setUserLimit(limit);
      return interaction.reply({
        embeds: [successEmbed('User Limit Updated', limit === 0 ? 'User limit removed (unlimited).' : `User limit set to **${limit}**.`)],
        ephemeral: true,
      });
    }

    if (sub === 'bitrate') {
      const maxKbps = Math.floor((interaction.guild.maximumBitrate || 96000) / 1000);
      const raw = interaction.fields.getTextInputValue('vc_bitrate').trim();
      const kbps = Number.parseInt(raw, 10);
      if (Number.isNaN(kbps) || kbps < 8 || kbps > maxKbps) {
        return interaction.reply({ embeds: [errorEmbed('Invalid Bitrate', `Enter a number between \`8\` and \`${maxKbps}\` kbps.`)], ephemeral: true });
      }
      await vc.setBitrate(kbps * 1000);
      return interaction.reply({
        embeds: [successEmbed('Bitrate Updated', `Voice bitrate set to **${kbps} kbps**.`)],
        ephemeral: true,
      });
    }
    return;
  }

  const pending = client.pendingActions?.get(pendingKey);

  if (!pending) {
    return interaction.reply({
      embeds:    [errorEmbed('Session Expired', 'This modal session has expired. Please run the command again.')],
      ephemeral: true,
    });
  }

  // ── Custom reason modal ───────────────────────────────────
  if (action === 'customreason') {
    const reason = interaction.fields.getTextInputValue('reason_input').trim();

    if (!reason || reason.length < 3) {
      return interaction.reply({
        embeds:    [errorEmbed('Invalid Reason', 'Please provide a reason of at least 3 characters.')],
        ephemeral: true,
      });
    }

    // Persist the user-typed reason into the pending action.
    pending.reason = reason;
    client.pendingActions.set(pendingKey, pending);

    const embed      = confirmationEmbed({ type: pending.type, target: pending.target, reason, duration: pending.duration });
    const components = buildConfirmationComponents(pendingKey);

    return interaction.update({ embeds: [embed], components });
  }

  // ── Custom duration modal ─────────────────────────────────
  if (action === 'customduration') {
    const rawDuration = interaction.fields.getTextInputValue('duration_input').trim();

    // `ms` converts "1h", "30m", "7d" etc. to milliseconds.
    // It returns undefined for unrecognised strings.
    const parsed = ms(rawDuration);
    if (!parsed || parsed <= 0) {
      return interaction.reply({
        embeds:    [errorEmbed('Invalid Duration', `\`${rawDuration}\` is not a valid duration. Use formats like \`30m\`, \`2h\`, \`7d\`.`)],
        ephemeral: true,
      });
    }

    pending.duration = parsed;
    client.pendingActions.set(pendingKey, pending);

    const embed      = confirmationEmbed({ type: pending.type, target: pending.target, reason: pending.reason, duration: parsed });
    const components = buildConfirmationComponents(pendingKey);

    return interaction.update({ embeds: [embed], components });
  }
}

module.exports = { handleModal };