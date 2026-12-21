const { PermissionFlagsBits } = require('discord.js');
const GuildSettings = require('../models/GuildSettings');
const { getPrefix } = require('../services/prefixService');
const { getGuildBranding } = require('../services/brandingService');
const { buildV2Card } = require('../utils/v2ComponentBuilder');
const { errorEmbed, successEmbed, formatDuration } = require('../utils/embedBuilder');
const { getMaintenanceState } = require('../services/maintenanceService');
const { isDeveloper } = require('../utils/permissions');

const BUILTIN_COMMANDS = new Set(['ping', 'prefix', 'help', 'stats', 'serverinfo', 'userinfo', 'clear']);

async function handleMessage(message, client) {
  if (!message.guild || message.author?.bot) return;

  const prefix = await getPrefix(message.guild.id);
  const content = message.content?.trim();
  if (!content) return;

  // Respond with current prefix when the bot is directly mentioned
  if (content === `<@${client.user.id}>` || content === `<@!${client.user.id}>`) {
    const branding = await getGuildBranding(message.guild.id);
    const payload = buildV2Card({
      accentColor: branding.accentColor,
      title: 'F.R.I.D.A.Y Prefix Info',
      body: `My current prefix in **${message.guild.name}** is \`${prefix}\`.\nRun \`${prefix}help\` or use slash commands (\`/\`).`,
      thumbnailUrl: branding.logoUrl || client.user.displayAvatarURL({ size: 128 }),
      footerText: branding.footerText,
    });
    return message.reply(payload).catch(() => {});
  }

  const gs = await GuildSettings.findOne({ guildId: message.guild.id })
    .select('skipPrefixChannels commandAliases')
    .lean()
    .catch(() => null);

  const isSkipChannel = gs?.skipPrefixChannels?.includes(message.channel.id);
  const hasPrefix = content.startsWith(prefix);

  if (!hasPrefix && !isSkipChannel) return;

  const body = hasPrefix ? content.slice(prefix.length).trim() : content;
  const rawArgs = body.split(/\s+/);
  let cmdName = rawArgs.shift()?.toLowerCase();
  if (!cmdName) return;

  // Resolve custom server alias if configured
  if (gs?.commandAliases && gs.commandAliases[cmdName]) {
    cmdName = gs.commandAliases[cmdName].toLowerCase();
  }

  if (!BUILTIN_COMMANDS.has(cmdName)) return;

  // Maintenance gate
  const maintenance = await getMaintenanceState().catch(() => ({ enabled: false }));
  if (maintenance.enabled) {
    const isDev = await isDeveloper(message.author, client);
    if (!isDev) {
      return message.reply({ embeds: [errorEmbed('Maintenance Mode', maintenance.reason)] }).catch(() => {});
    }
  }

  const branding = await getGuildBranding(message.guild.id);

  if (cmdName === 'ping') {
    const sent = await message.reply('Pinging…').catch(() => null);
    if (!sent) return;
    const rtt = sent.createdTimestamp - message.createdTimestamp;
    return sent.edit({
      content: '',
      embeds: [successEmbed('Pong!', `📡 **WebSocket:** ${client.ws.ping} ms\n⚡ **Roundtrip:** ${rtt} ms`)],
    }).catch(() => {});
  }

  if (cmdName === 'prefix') {
    return message.reply(
      buildV2Card({
        accentColor: branding.accentColor,
        title: 'Server Prefix',
        body: `Current prefix: \`${prefix}\`\nAdmins can change it with \`/prefix set <new_prefix>\`.`,
        footerText: branding.footerText,
      })
    ).catch(() => {});
  }

  if (cmdName === 'help') {
    const { buildHelpPayload } = require('../commands/utility/help');
    const payload = await buildHelpPayload({
      client,
      guild: message.guild,
      user: message.author,
      categoryKey: 'overview',
    });
    return message.reply(payload).catch(() => {});
  }

  if (cmdName === 'stats') {
    return message.reply(
      buildV2Card({
        accentColor: branding.accentColor,
        title: 'F.R.I.D.A.Y Stats',
        body:
          `⏱️ **Uptime:** ${formatDuration(client.uptime ?? 0)}\n` +
          `🌐 **Guilds:** ${client.guilds.cache.size}\n` +
          `⚡ **Commands:** ${client.commands?.size ?? 0}\n` +
          `📡 **Ping:** ${client.ws.ping} ms`,
        thumbnailUrl: branding.logoUrl || client.user.displayAvatarURL({ size: 128 }),
        footerText: branding.footerText,
      })
    ).catch(() => {});
  }

  if (cmdName === 'serverinfo') {
    const g = message.guild;
    return message.reply(
      buildV2Card({
        accentColor: branding.accentColor,
        title: g.name,
        body:
          `🆔 **ID:** \`${g.id}\`\n` +
          `👑 **Owner:** <@${g.ownerId}>\n` +
          `👥 **Members:** ${g.memberCount}\n` +
          `💬 **Channels:** ${g.channels.cache.size}\n` +
          `🎭 **Roles:** ${g.roles.cache.size}`,
        thumbnailUrl: g.iconURL({ size: 256 }) || branding.logoUrl,
        bannerUrl: branding.bannerUrl || g.bannerURL({ size: 512 }),
        footerText: branding.footerText,
      })
    ).catch(() => {});
  }

  if (cmdName === 'userinfo') {
    const target = message.mentions.members.first() || message.member;
    return message.reply(
      buildV2Card({
        accentColor: branding.accentColor,
        title: target.user.tag,
        body:
          `🆔 **ID:** \`${target.id}\`\n` +
          `📅 **Joined Server:** <t:${Math.floor((target.joinedTimestamp || Date.now()) / 1000)}:R>\n` +
          `🗓️ **Account Created:** <t:${Math.floor(target.user.createdTimestamp / 1000)}:R>\n` +
          `🎭 **Highest Role:** ${target.roles.highest}`,
        thumbnailUrl: target.user.displayAvatarURL({ size: 256 }),
        footerText: branding.footerText,
      })
    ).catch(() => {});
  }

  if (cmdName === 'clear') {
    if (!message.member.permissions.has(PermissionFlagsBits.ManageMessages)) {
      return message.reply({ embeds: [errorEmbed('Permission Denied', 'You need `Manage Messages` to use this command.')] }).catch(() => {});
    }
    const amount = Number.parseInt(rawArgs[0], 10);
    if (Number.isNaN(amount) || amount < 1 || amount > 100) {
      return message.reply({ embeds: [errorEmbed('Invalid Amount', `Usage: \`${prefix}clear <1-100>\``)] }).catch(() => {});
    }
    await message.delete().catch(() => {});
    const deleted = await message.channel.bulkDelete(amount, true).catch(() => null);
    if (!deleted) {
      return message.channel.send({ embeds: [errorEmbed('Failed', 'Could not bulk delete messages (messages older than 14 days cannot be bulk deleted).')] }).catch(() => {});
    }
    const note = await message.channel.send({ embeds: [successEmbed('Cleared', `Deleted **${deleted.size}** message(s).`)] }).catch(() => null);
    if (note) setTimeout(() => note.delete().catch(() => {}), 4000);
  }
}

module.exports = { handleMessage };
