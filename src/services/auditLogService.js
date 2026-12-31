const { AuditLogEvent } = require('discord.js');
const GuildSettings = require('../models/GuildSettings');
const { buildV2Card } = require('../utils/v2ComponentBuilder');
const { COLORS } = require('../utils/embedBuilder');
const { captureError } = require('./errorLogService');

async function getAuditLogChannel(guild) {
  if (!guild) return null;
  const gs = await GuildSettings.findOne({ guildId: guild.id }).select('auditLogs').lean().catch(() => null);
  if (!gs?.auditLogs?.enabled || !gs.auditLogs.channelId) return null;

  const ch =
    guild.channels.cache.get(gs.auditLogs.channelId) ||
    (await guild.channels.fetch(gs.auditLogs.channelId).catch(() => null));
  return ch?.isTextBased() ? ch : null;
}

async function sendAuditCard(guild, cardOpts) {
  const logChannel = await getAuditLogChannel(guild);
  if (!logChannel) return;
  await logChannel.send(buildV2Card(cardOpts)).catch((err) => {
    captureError('auditLogService.send', err, { guildId: guild.id });
  });
}

async function logMemberJoin(member) {
  if (!member?.guild || member.user?.bot) return;
  const createdTs = Math.floor(member.user.createdTimestamp / 1000);
  await sendAuditCard(member.guild, {
    accentColor: COLORS.SUCCESS,
    title: '📥 Member Joined',
    body: [
      `**Member:** <@${member.id}> (${member.user.tag})`,
      `**Account Created:** <t:${createdTs}:R>`,
      `**Member Count:** #${member.guild.memberCount}`,
    ].join('\n'),
    thumbnailUrl: member.user.displayAvatarURL({ size: 128 }),
    footerText: `User ID: ${member.id}`,
  });
}

async function logMemberLeave(member) {
  if (!member?.guild || member.user?.bot) return;
  const roles = member.roles?.cache
    ? member.roles.cache.filter(r => r.id !== member.guild.id).map(r => `<@&${r.id}>`).slice(0, 10)
    : [];
  await sendAuditCard(member.guild, {
    accentColor: COLORS.DANGER,
    title: '📤 Member Left',
    body: [
      `**Member:** <@${member.id}> (${member.user?.tag || 'Unknown'})`,
      `**Roles:** ${roles.length ? roles.join(', ') : '*None*'}`,
      `**Member Count:** ${member.guild.memberCount}`,
    ].join('\n'),
    thumbnailUrl: member.user?.displayAvatarURL?.({ size: 128 }) || undefined,
    footerText: `User ID: ${member.id}`,
  });
}

const LOGGED_AUDIT_EVENTS = new Map([
  [AuditLogEvent.MemberBanAdd, { title: '🔨 Member Banned', color: COLORS.DANGER }],
  [AuditLogEvent.MemberBanRemove, { title: '🔓 Member Unbanned', color: COLORS.SUCCESS }],
  [AuditLogEvent.MemberKick, { title: '👢 Member Kicked', color: COLORS.WARNING }],
  [AuditLogEvent.ChannelCreate, { title: '📁 Channel Created', color: COLORS.PRIMARY }],
  [AuditLogEvent.ChannelDelete, { title: '🗑️ Channel Deleted', color: COLORS.DANGER }],
  [AuditLogEvent.RoleCreate, { title: '🏷️ Role Created', color: COLORS.PRIMARY }],
  [AuditLogEvent.RoleDelete, { title: '🗑️ Role Deleted', color: COLORS.DANGER }],
]);

async function logGuildAuditEntry(entry, guild) {
  if (!entry || !guild) return;
  const meta = LOGGED_AUDIT_EVENTS.get(entry.action);
  if (!meta) return;

  const executorText = entry.executorId ? `<@${entry.executorId}>` : 'Unknown';
  const targetText = entry.targetId ? `\`${entry.targetId}\`` : 'Unknown';
  const reasonText = entry.reason ? `\n**Reason:** ${entry.reason}` : '';

  await sendAuditCard(guild, {
    accentColor: meta.color,
    title: meta.title,
    body: `**Executor:** ${executorText}\n**Target:** ${targetText}${reasonText}`,
    footerText: `Audit ID: ${entry.id}`,
  });
}

module.exports = {
  logMemberJoin,
  logMemberLeave,
  logGuildAuditEntry,
};
