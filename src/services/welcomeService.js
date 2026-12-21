const { EmbedBuilder } = require('discord.js');
const GuildSettings = require('../models/GuildSettings');
const { getGuildBranding } = require('./brandingService');
const { buildV2Card, parseAccentColor } = require('../utils/v2ComponentBuilder');

function formatWelcomeText(template, { member, guild, inviterId = null }) {
  if (!template) return '';
  return template
    .replaceAll('{user}', `<@${member.id}>`)
    .replaceAll('{user.tag}', member.user.tag)
    .replaceAll('{user.name}', member.displayName || member.user.username)
    .replaceAll('{server}', guild.name)
    .replaceAll('{memberCount}', String(guild.memberCount))
    .replaceAll('{inviter}', inviterId ? `<@${inviterId}>` : 'Unknown');
}

async function buildWelcomePayload(member, inviterId = null, guildArg = null) {
  const guild = guildArg || member.guild;
  const gs = await GuildSettings.forGuild(guild.id);
  const cfg = gs.welcome || {};
  const branding = await getGuildBranding(guild.id);

  const title = formatWelcomeText(cfg.title || 'Welcome to {server}!', { member, guild, inviterId });
  const description = formatWelcomeText(
    cfg.description || 'Hey {user}, welcome to **{server}**! You are member **#{memberCount}**.',
    { member, guild, inviterId }
  );

  const thumbnailUrl = cfg.showThumbnail !== false
    ? member.user.displayAvatarURL({ size: 256 })
    : (branding.logoUrl || guild.iconURL({ size: 256 }) || null);
  const bannerUrl = cfg.bannerUrl || branding.bannerUrl || null;
  const footerText = branding.footerText || `${guild.name} • Welcome System`;

  const payload = buildV2Card({
    accentColor: null,
    title,
    body: `Welcome <@${member.id}>!\n\n${description}`,
    thumbnailUrl,
    bannerUrl,
    footerText,
  });
  payload.allowedMentions = { users: [member.id] };
  return payload;
}

async function sendWelcomeMessage(member, inviterId = null) {
  const gs = await GuildSettings.findOne({ guildId: member.guild.id }).lean().catch(() => null);
  const cfg = gs?.welcome;
  if (!cfg?.enabled || !cfg.channelId) return;

  const channel = member.guild.channels.cache.get(cfg.channelId);
  if (channel?.isTextBased()) {
    const payload = await buildWelcomePayload(member, inviterId);
    await channel.send(payload).catch(() => {});
  }

  if (cfg.dmEnabled && cfg.dmMessage) {
    const dmText = formatWelcomeText(cfg.dmMessage, { member, guild: member.guild, inviterId });
    await member.send(dmText).catch(() => {});
  }
}

module.exports = {
  formatWelcomeText,
  buildWelcomePayload,
  sendWelcomeMessage,
};
