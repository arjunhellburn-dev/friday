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

const {
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
} = require('discord.js');
const { infoEmbed, errorEmbed, successEmbed, confirmationEmbed } = require('../utils/embedBuilder');
const { buildConfirmationComponents }              = require('../utils/componentBuilder');
const { RoleMenu, toggleRoleForMember }            = require('../services/rolePanelService');
const { TempVoiceChannel }                         = require('../services/joinToCreateService');
const GuildSettings                                = require('../models/GuildSettings');
const ticketService                                = require('../services/ticketService');

async function handleSelectMenu(interaction, client) {
  const { customId } = interaction;
  if (!customId.startsWith('friday_')) return;

  const parts = customId.split('_');
  const action = parts[1];
  const pendingKey = parts[2];

  // ── Ticket Category Dropdown ──────────────────────────────
  if (action === 'ticketcat') {
    const categoryName = interaction.values[0];
    const gs = await GuildSettings.forGuild(interaction.guildId);
    if (gs.tickets?.requireModal !== false) {
      const modal = new ModalBuilder()
        .setCustomId(`friday_ticketmodal_${categoryName.slice(0, 60)}`)
        .setTitle(`Ticket: ${categoryName.slice(0, 35)}`)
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
    const res = await ticketService.createTicket(interaction.guild, interaction.user, categoryName, categoryName);
    if (res.error) return interaction.editReply({ embeds: [errorEmbed('Ticket Error', res.error)] });
    return interaction.editReply({ embeds: [successEmbed('Ticket Created', `Your ticket has been opened: <#${res.channel.id}>.`)] });
  }

  // ── Help Category Dropdown ────────────────────────────────
  if (action === 'help') {
    const ownerId = parts[2];
    if (interaction.user.id !== ownerId) {
      return interaction.reply({
        embeds: [errorEmbed('Not Your Menu', 'Run `/help` yourself to browse command categories.')],
        ephemeral: true,
      });
    }
    const { buildHelpPayload } = require('../commands/utility/help');
    const categoryKey = interaction.values[0];
    const payload = await buildHelpPayload({
      client,
      guild: interaction.guild,
      user: interaction.user,
      categoryKey,
    });
    return interaction.update(payload);
  }

  // ── Dropdown Roles / Role Panel ───────────────────────────
  if (action === 'roledrop') {
    await interaction.deferReply({ ephemeral: true });
    const messageId = parts[2];
    const menu = await RoleMenu.findOne({ guildId: interaction.guildId, messageId }).lean();
    if (!menu) {
      return interaction.editReply({ embeds: [errorEmbed('Menu Not Found', 'This role dropdown is no longer configured.')] });
    }

    const member = await interaction.guild.members.fetch(interaction.user.id).catch(() => null);
    if (!member) {
      return interaction.editReply({ embeds: [errorEmbed('Error', 'Could not resolve your server membership.')] });
    }

    const selected = new Set(interaction.values);
    const added = [];
    const removed = [];

    for (const item of menu.items) {
      const hasRole = member.roles.cache.has(item.roleId);
      const shouldHave = selected.has(item.roleId);
      if (hasRole !== shouldHave) {
        const res = await toggleRoleForMember(member, item.roleId);
        if (!res.error) {
          if (res.added) added.push(`<@&${item.roleId}>`);
          else removed.push(`<@&${item.roleId}>`);
        }
      }
    }

    const summary = [];
    if (added.length) summary.push(`**Added:** ${added.join(', ')}`);
    if (removed.length) summary.push(`**Removed:** ${removed.join(', ')}`);
    return interaction.editReply({
      embeds: [infoEmbed('Roles Updated', summary.join('\n') || 'No role changes were made.')],
    });
  }

  // ── Join-to-Create VC Region ──────────────────────────────
  if (action === 'jtcregion') {
    const channelId = parts[2];
    const tempDoc = await TempVoiceChannel.findOne({ channelId }).lean();
    if (!tempDoc || tempDoc.ownerId !== interaction.user.id) {
      return interaction.reply({ embeds: [errorEmbed('Owner Only', 'Only the channel owner can change the region.')], ephemeral: true });
    }
    const vc = interaction.guild.channels.cache.get(channelId);
    if (!vc) return interaction.reply({ embeds: [errorEmbed('Not Found', 'Voice channel no longer exists.')], ephemeral: true });

    const region = interaction.values[0] === 'auto' ? null : interaction.values[0];
    await vc.setRTCRegion(region);
    return interaction.update({
      embeds: [successEmbed('Region Updated', `Voice region set to **${region || 'Automatic'}**.`)],
      components: [],
    });
  }

  // ── Join-to-Create VC Template ────────────────────────────
  if (action === 'jtctemplate') {
    const channelId = parts[2];
    const tempDoc = await TempVoiceChannel.findOne({ channelId }).lean();
    if (!tempDoc || tempDoc.ownerId !== interaction.user.id) {
      return interaction.reply({ embeds: [errorEmbed('Owner Only', 'Only the channel owner can apply a template.')], ephemeral: true });
    }
    const vc = interaction.guild.channels.cache.get(channelId);
    if (!vc) return interaction.reply({ embeds: [errorEmbed('Not Found', 'Voice channel no longer exists.')], ephemeral: true });

    const presets = {
      gaming: { name: `🎮 ${interaction.member.displayName}'s Gaming`, limit: 5 },
      chill:  { name: `🎵 ${interaction.member.displayName}'s Chill`,  limit: 0 },
      duo:    { name: `🔒 ${interaction.member.displayName}'s Duo`,    limit: 2 },
      stream: { name: `🎙️ ${interaction.member.displayName}'s Stream`, limit: 4 },
      study:  { name: `📚 ${interaction.member.displayName}'s Study`,  limit: 10 },
    };
    const chosen = presets[interaction.values[0]];
    if (chosen) {
      await vc.setName(chosen.name.slice(0, 95));
      await vc.setUserLimit(chosen.limit);
    }
    return interaction.update({
      embeds: [successEmbed('Template Applied', `Updated channel to **${chosen?.name}** (limit: ${chosen?.limit || 'Unlimited'}).`)],
      components: [],
    });
  }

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

async function handleUserSelectMenu(interaction) {
  const { customId, guild } = interaction;

  // Ticket user toggle
  if (customId.startsWith('friday_ticketusers_')) {
    const channelId = customId.split('_')[2];
    const targetId = interaction.values[0];
    const ch = guild.channels.cache.get(channelId);
    if (!ch) return interaction.reply({ embeds: [errorEmbed('Not Found', 'Ticket channel not found.')], ephemeral: true });

    const existing = ch.permissionOverwrites.cache.get(targetId);
    if (existing?.allow?.has('ViewChannel')) {
      await ch.permissionOverwrites.delete(targetId);
      return interaction.update({ embeds: [successEmbed('User Removed', `Removed <@${targetId}> from this ticket.`)], components: [] });
    }
    await ch.permissionOverwrites.edit(targetId, { ViewChannel: true, SendMessages: true, ReadMessageHistory: true });
    return interaction.update({ embeds: [successEmbed('User Added', `Added <@${targetId}> to this ticket.`)], components: [] });
  }

  if (!customId.startsWith('friday_jtcuser_')) return;

  const parts = customId.split('_');
  const sub = parts[2]; // invite | ban | permit | transfer
  const channelId = parts[3];
  const targetId = interaction.values[0];

  const tempDoc = await TempVoiceChannel.findOne({ channelId });
  if (!tempDoc || tempDoc.ownerId !== interaction.user.id) {
    return interaction.reply({ embeds: [errorEmbed('Owner Only', 'Only the channel owner can perform this action.')], ephemeral: true });
  }

  const vc = guild.channels.cache.get(channelId);
  if (!vc) return interaction.reply({ embeds: [errorEmbed('Not Found', 'Voice channel no longer exists.')], ephemeral: true });

  const targetMember = await guild.members.fetch(targetId).catch(() => null);
  if (!targetMember) return interaction.reply({ embeds: [errorEmbed('Not Found', 'Selected member not found.')], ephemeral: true });

  if (sub === 'permit' || sub === 'invite') {
    await vc.permissionOverwrites.edit(targetId, { Connect: true, ViewChannel: true, Speak: true });
    if (sub === 'invite') {
      const inv = await vc.createInvite({ maxAge: 300, maxUses: 1 }).catch(() => null);
      await targetMember.send(`📩 <@${interaction.user.id}> invited you to join **${vc.name}** in **${guild.name}**${inv ? `: ${inv.url}` : ''}`).catch(() => {});
      return interaction.update({ embeds: [successEmbed('User Invited', `Granted access and sent an invite to ${targetMember}.`)], components: [] });
    }
    return interaction.update({ embeds: [successEmbed('User Permitted', `${targetMember} can now join and speak in **${vc.name}**.`)], components: [] });
  }

  if (sub === 'ban') {
    if (targetId === interaction.user.id) {
      return interaction.reply({ embeds: [errorEmbed('Invalid Target', 'You cannot ban yourself from your own VC.')], ephemeral: true });
    }
    await vc.permissionOverwrites.edit(targetId, { Connect: false, ViewChannel: false });
    if (targetMember.voice?.channelId === channelId) {
      await targetMember.voice.disconnect('Banned from temporary VC by owner').catch(() => {});
    }
    return interaction.update({ embeds: [successEmbed('User Banned', `${targetMember} has been banned from **${vc.name}**.`)], components: [] });
  }

  if (sub === 'transfer') {
    tempDoc.ownerId = targetId;
    await tempDoc.save();
    await vc.permissionOverwrites.edit(targetId, {
      ManageChannels: true, MoveMembers: true, Connect: true, ViewChannel: true, Speak: true,
    }).catch(() => {});
    return interaction.update({ embeds: [successEmbed('Ownership Transferred', `${targetMember} is now the owner of **${vc.name}**.`)], components: [] });
  }
}

module.exports = { handleSelectMenu, handleUserSelectMenu };