const {
  ChannelType,
  PermissionFlagsBits,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
} = require('discord.js');
const GuildSettings = require('../models/GuildSettings');
const TempVoiceChannel = require('../models/TempVoiceChannel');
const { getGuildBranding } = require('./brandingService');
const { buildV2Card } = require('../utils/v2ComponentBuilder');
const config = require('../config');

const BUTTON_GRID = [
  [
    { id: 'lock',     label: 'Lock',     emoji: config.emoji.vcLock },
    { id: 'unlock',   label: 'Unlock',   emoji: config.emoji.vcUnlock },
    { id: 'hide',     label: 'Hide',     emoji: config.emoji.vcHide },
    { id: 'unhide',   label: 'Unhide',   emoji: config.emoji.vcUnhide },
  ],
  [
    { id: 'limit',    label: 'Limit',    emoji: config.emoji.vcLimit },
    { id: 'invite',   label: 'Invite',   emoji: config.emoji.vcInvite },
    { id: 'ban',      label: 'Ban',      emoji: config.emoji.vcBan },
    { id: 'permit',   label: 'Permit',   emoji: config.emoji.vcPermit },
  ],
  [
    { id: 'rename',   label: 'Rename',   emoji: config.emoji.vcRename },
    { id: 'bitrate',  label: 'Bitrate',  emoji: config.emoji.vcBitrate },
    { id: 'region',   label: 'Region',   emoji: config.emoji.vcRegion },
    { id: 'template', label: 'Template', emoji: config.emoji.vcTemplate },
  ],
  [
    { id: 'chat',     label: 'Chat',     emoji: config.emoji.vcChat },
    { id: 'waiting',  label: 'Waiting',  emoji: config.emoji.vcWaiting },
    { id: 'claim',    label: 'Claim',    emoji: config.emoji.vcClaim },
    { id: 'transfer', label: 'Transfer', emoji: config.emoji.vcTransfer },
  ],
];

async function buildControlPanel(channelId = null, ownerId = null, guild = null) {
  const branding = guild ? await getGuildBranding(guild.id).catch(() => null) : null;
  const iconURL = branding?.logoUrl || guild?.iconURL({ size: 128 }) || null;

  const actionRows = BUTTON_GRID.map(rowItems => {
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

  return buildV2Card({
    accentColor: null, // Transparent/frameless premium look
    title: 'F.R.I.D.A.Y Interface',
    body:
      'Use this interface to manage your voice channel.\n' +
      'You can also use `/jointocreate` slash commands.' +
      (ownerId ? `\n\n**Owner:** <@${ownerId}>` : ''),
    thumbnailUrl: iconURL,
    footerText: 'Use the buttons below to manage your voice channel',
    actionRows,
  });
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
  if (
    cfg?.enabled &&
    cfg.triggerChannelId &&
    newState.channelId === cfg.triggerChannelId &&
    oldState.channelId !== newState.channelId
  ) {
    const member = newState.member || await guild.members.fetch(newState.id).catch(() => null);
    if (!member || member.user?.bot) return;

    const channelName = (cfg.defaultName || "{user}'s VC").replace('{user}', member.displayName).slice(0, 95);
    const candidateParent = cfg.categoryId || newState.channel?.parentId || null;
    const validParent = candidateParent && guild.channels.cache.get(candidateParent)?.type === ChannelType.GuildCategory
      ? candidateParent
      : null;

    let created = await guild.channels.create({
      name: channelName,
      type: ChannelType.GuildVoice,
      parent: validParent,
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
    }).catch(async (err) => {
      // Fallback: if setting permissionOverwrites failed (e.g. missing ManageRoles on category), create without overwrites
      console.warn('[JoinToCreate] Channel create with overwrites failed, retrying without overwrites:', err.message);
      return guild.channels.create({
        name: channelName,
        type: ChannelType.GuildVoice,
        parent: validParent,
        userLimit: cfg.userLimit || 0,
      }).catch((err2) => {
        console.error('[JoinToCreate] Channel create failed:', err2.message);
        return null;
      });
    });

    if (created) {
      await TempVoiceChannel.create({
        guildId: guild.id,
        channelId: created.id,
        ownerId: member.id,
      });
      await member.voice.setChannel(created).catch((err) => {
        console.warn('[JoinToCreate] Failed to move member to new VC:', err.message);
      });
      const panel = await buildControlPanel(created.id, member.id, guild);
      await created.send(panel).catch((err) => {
        console.warn('[JoinToCreate] Failed to send control panel in VC:', err.message);
      });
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
