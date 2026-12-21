const {
  ChannelType,
  PermissionFlagsBits,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
} = require('discord.js');
const GuildSettings = require('../models/GuildSettings');
const TempVoiceChannel = require('../models/TempVoiceChannel');
const { getGuildBranding } = require('./brandingService');
const { parseAccentColor } = require('../utils/v2ComponentBuilder');

const BUTTON_GRID = [
  [
    { id: 'lock',     label: 'Lock',     emoji: '🔒' },
    { id: 'unlock',   label: 'Unlock',   emoji: '🔓' },
    { id: 'hide',     label: 'Hide',     emoji: '🙈' },
    { id: 'unhide',   label: 'Unhide',   emoji: '👁️' },
  ],
  [
    { id: 'limit',    label: 'Limit',    emoji: '👥' },
    { id: 'invite',   label: 'Invite',   emoji: '📩' },
    { id: 'ban',      label: 'Ban',      emoji: '🚫' },
    { id: 'permit',   label: 'Permit',   emoji: '✅' },
  ],
  [
    { id: 'rename',   label: 'Rename',   emoji: '✏️' },
    { id: 'bitrate',  label: 'Bitrate',  emoji: '🎧' },
    { id: 'region',   label: 'Region',   emoji: '🌐' },
    { id: 'template', label: 'Template', emoji: '📑' },
  ],
  [
    { id: 'chat',     label: 'Chat',     emoji: '💬' },
    { id: 'waiting',  label: 'Waiting',  emoji: '⏳' },
    { id: 'claim',    label: 'Claim',    emoji: '👑' },
    { id: 'transfer', label: 'Transfer', emoji: '🔄' },
  ],
];

async function buildControlPanel(channelId = null, ownerId = null, guild = null) {
  const branding = guild ? await getGuildBranding(guild.id).catch(() => null) : null;
  const color = parseAccentColor(branding?.accentColor || '#9B59B6');
  const iconURL = branding?.logoUrl || guild?.iconURL({ size: 128 }) || undefined;

  const embed = new EmbedBuilder()
    .setColor(color)
    .setAuthor({
      name: 'F.R.I.D.A.Y Interface',
      iconURL,
    })
    .setDescription(
      'You can use this interface to manage your voice channel.\n' +
      'You can also use `/jointocreate` slash commands!' +
      (ownerId ? `\n\n**Owner:** <@${ownerId}>` : '')
    )
    .setFooter({ text: 'Use the buttons below to manage your voice channel' });

  const components = BUTTON_GRID.map(rowItems => {
    const row = new ActionRowBuilder();
    for (const item of rowItems) {
      const customId = channelId
        ? `friday_jtc_${item.id}_${channelId}`
        : `friday_jtc_${item.id}`;
      row.addComponents(
        new ButtonBuilder()
          .setCustomId(customId)
          .setLabel(item.label)
          .setEmoji(item.emoji)
          .setStyle(ButtonStyle.Secondary)
      );
    }
    return row;
  });

  return { embeds: [embed], components };
}

/**
 * Resolves the target temporary VC either from an explicit channelId
 * in the button customId or from the user's current voice channel.
 */
async function resolveTargetVC(interaction, explicitChannelId = null) {
  const channelId = explicitChannelId || interaction.member?.voice?.channelId;
  if (!channelId) {
    return { error: 'Join your temporary voice channel first to use these controls.' };
  }

  const tempDoc = await TempVoiceChannel.findOne({ channelId });
  if (!tempDoc) {
    return { error: 'You are not in an active temporary voice channel.' };
  }

  const vc = interaction.guild.channels.cache.get(channelId);
  if (!vc) {
    return { error: 'That voice channel no longer exists.' };
  }

  return { tempDoc, vc, channelId };
}

async function handleVoiceStateUpdate(oldState, newState) {
  const guild = newState.guild || oldState.guild;
  if (!guild) return;

  const gs = await GuildSettings.findOne({ guildId: guild.id }).lean();
  const cfg = gs?.joinToCreate;

  // ── User joined the trigger channel ─────────────────────────
  if (cfg?.enabled && cfg.triggerChannelId && newState.channelId === cfg.triggerChannelId && newState.member) {
    const member = newState.member;
    const channelName = (cfg.defaultName || "{user}'s VC").replace('{user}', member.displayName).slice(0, 95);

    const created = await guild.channels.create({
      name: channelName,
      type: ChannelType.GuildVoice,
      parent: cfg.categoryId || newState.channel?.parentId || null,
      userLimit: cfg.userLimit || 0,
      permissionOverwrites: [
        {
          id: member.id,
          allow: [
            PermissionFlagsBits.ManageChannels,
            PermissionFlagsBits.MoveMembers,
            PermissionFlagsBits.Connect,
            PermissionFlagsBits.ViewChannel,
            PermissionFlagsBits.Speak,
          ],
        },
      ],
    }).catch(() => null);

    if (created) {
      await TempVoiceChannel.create({
        guildId: guild.id,
        channelId: created.id,
        ownerId: member.id,
      });
      await member.voice.setChannel(created).catch(() => {});
      const panel = await buildControlPanel(created.id, member.id, guild);
      await created.send(panel).catch(() => {});
    }
  }

  // ── User left a temporary channel ───────────────────────────
  if (oldState.channelId && oldState.channelId !== newState.channelId) {
    const tempDoc = await TempVoiceChannel.findOne({ channelId: oldState.channelId });
    if (tempDoc) {
      const ch = guild.channels.cache.get(oldState.channelId);
      if (!ch || ch.members.size === 0) {
        await TempVoiceChannel.deleteOne({ _id: tempDoc._id });
        if (ch) await ch.delete('Empty Join-to-Create temporary VC').catch(() => {});
      }
    }
  }
}

module.exports = {
  TempVoiceChannel,
  BUTTON_GRID,
  buildControlPanel,
  resolveTargetVC,
  handleVoiceStateUpdate,
};
