const { ChannelType, PermissionFlagsBits } = require('discord.js');
const GuildSettings = require('../models/GuildSettings');
const ProtectionSettings = require('../models/ProtectionSettings');
const antiLinkService = require('./antiLinkService');
const antiSpamService = require('./antiSpamService');
const wordBlacklistService = require('./wordBlacklistService');
const { buildV2Card } = require('../utils/v2ComponentBuilder');
const { COLORS } = require('../utils/embedBuilder');
const config = require('../config');

const DEFAULT_BLOCKED_DOMAINS = [
  'discord.gg',
  'discord.com/invite',
  'discordapp.com/invite',
  'bit.ly',
  'tinyurl.com',
];

async function ensureSecurityLogChannel(guild) {
  const existing = guild.channels.cache.find(
    (c) =>
      c.type === ChannelType.GuildText &&
      ['friday-security-logs', 'security-logs', 'mod-logs'].includes(c.name)
  );
  if (existing) return existing;

  const me = guild.members.me || (await guild.members.fetchMe().catch(() => null));
  if (!me?.permissions?.has(PermissionFlagsBits.ManageChannels)) {
    return null;
  }

  return guild.channels
    .create({
      name: 'friday-security-logs',
      type: ChannelType.GuildText,
      topic: 'F.R.I.D.A.Y Security, Moderation & Message Audit Logs',
      permissionOverwrites: [
        {
          id: guild.roles.everyone.id,
          deny: [PermissionFlagsBits.ViewChannel],
        },
        {
          id: me.id,
          allow: [
            PermissionFlagsBits.ViewChannel,
            PermissionFlagsBits.SendMessages,
            PermissionFlagsBits.EmbedLinks,
          ],
        },
      ],
    })
    .catch(() => null);
}

async function runAutoSetup(guild, { force = false } = {}) {
  if (!guild?.id) return { skipped: true, reason: 'invalid_guild' };

  if (!force) {
    const [existingGuild, existingProtection] = await Promise.all([
      GuildSettings.findOne({ guildId: guild.id }).lean(),
      ProtectionSettings.findOne({ guildId: guild.id }).lean(),
    ]);
    if (existingGuild || existingProtection) {
      return { skipped: true, reason: 'already_configured' };
    }
  }

  const logChannel = await ensureSecurityLogChannel(guild);
  const logChannelId = logChannel?.id || null;
  const ownerWhitelist = guild.ownerId ? [guild.ownerId] : [];

  const gs = await GuildSettings.forGuild(guild.id);
  if (logChannelId) {
    gs.modLogChannelId = logChannelId;
    gs.auditLogs.channelId = logChannelId;
  }
  gs.auditLogs.enabled = Boolean(logChannelId);
  gs.auditLogs.logDeletes = true;
  gs.auditLogs.logEdits = true;
  await gs.save();

  const ps = await ProtectionSettings.forGuild(guild.id);
  ps.antiNuke.enabled = true;
  ps.antiNuke.punishment = 'ban';
  ps.antiNuke.whitelist = ownerWhitelist;
  if (logChannelId) ps.antiNuke.logChannelId = logChannelId;

  ps.antiSpam.enabled = true;
  ps.antiSpam.deleteMessages = true;
  ps.antiSpam.whitelist = ownerWhitelist;
  if (logChannelId) ps.antiSpam.logChannelId = logChannelId;

  ps.antiLink.enabled = true;
  ps.antiLink.mode = 'blacklist';
  ps.antiLink.blockedDomains = [...DEFAULT_BLOCKED_DOMAINS];
  ps.antiLink.punishment = 'delete_only';
  ps.antiLink.whitelist = ownerWhitelist;
  if (logChannelId) ps.antiLink.logChannelId = logChannelId;

  ps.wordBlacklist.enabled = true;
  ps.wordBlacklist.deleteMessages = true;
  ps.wordBlacklist.whitelist = ownerWhitelist;
  if (logChannelId) ps.wordBlacklist.logChannelId = logChannelId;

  await ps.save();

  antiLinkService.invalidateCache(guild.id);
  antiSpamService.invalidateCache(guild.id);
  wordBlacklistService.invalidateCache(guild.id);

  const e = config.emoji;
  const summaryCard = buildV2Card({
    accentColor: COLORS.SUCCESS,
    title: `${e.mod || '🛡️'} F.R.I.D.A.Y Free Security Auto-Setup Complete`,
    body: [
      `F.R.I.D.A.Y has automatically activated all **free** security protections for **${guild.name}**:`,
      '',
      `• ${e.antiNuke || '🛡️'} **Anti-Nuke:** Enabled (\`ban\` punishment, owner whitelisted)`,
      `• ${e.success || '✅'} **Anti-Spam:** Enabled (message delete + escalating ladder)`,
      `• ${e.antiLink || '🔗'} **Anti-Link:** Enabled (\`blacklist\` mode: Discord invites & shorteners blocked)`,
      `• ${e.log || '📋'} **Word Blacklist:** Enabled (ready for words via \`/blacklist add\`)`,
      `• ${e.log || '📋'} **Mod & Audit Logs:** ${logChannelId ? `<#${logChannelId}> (deletes & edits logged)` : 'Skipped (missing Manage Channels permission — run `/logs setup`)'}`,
      '',
      `**Server Owner Whitelisted:** ${guild.ownerId ? `<@${guild.ownerId}>` : 'N/A'}`,
      `Customize anytime with \`/antinuke\`, \`/antispam\`, \`/antilink\`, \`/blacklist\`, and \`/logs\`.`,
    ].join('\n'),
    thumbnailUrl: guild.iconURL?.({ size: 128 }) || undefined,
    footerText: 'F.R.I.D.A.Y  •  Free Security Auto-Setup',
  });

  if (logChannel) {
    await logChannel.send(summaryCard).catch(() => {});
  } else {
    const owner = await guild.fetchOwner?.().catch(() => null);
    if (owner) {
      await owner.send(summaryCard).catch(() => {});
    }
  }

  return { skipped: false, logChannelId };
}

module.exports = { runAutoSetup, ensureSecurityLogChannel, DEFAULT_BLOCKED_DOMAINS };
