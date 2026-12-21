const {
  ChannelType,
  PermissionFlagsBits,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  AttachmentBuilder,
} = require('discord.js');
const GuildSettings = require('../models/GuildSettings');
const VerificationSession = require('../models/VerificationSession');
const { generateCaptchaPNG } = require('../utils/captchaGenerator');
const { buildV2Card } = require('../utils/v2ComponentBuilder');

async function applyUnverifiedPermissions(guild, roleId, verifyChannelId = null) {
  let updated = 0;
  for (const ch of guild.channels.cache.values()) {
    if (!ch.permissionOverwrites) continue;
    try {
      if (verifyChannelId && ch.id === verifyChannelId) {
        await ch.permissionOverwrites.edit(roleId, {
          ViewChannel: true,
          SendMessages: false,
          ReadMessageHistory: true,
        });
      } else {
        await ch.permissionOverwrites.edit(roleId, {
          ViewChannel: false,
          SendMessages: false,
          Connect: false,
        });
      }
      updated++;
    } catch {
      // Skip channels bot cannot manage
    }
  }
  return updated;
}

async function setupUnverifiedRole(guild) {
  const gs = await GuildSettings.forGuild(guild.id);
  let role = gs.verification?.unverifiedRoleId
    ? guild.roles.cache.get(gs.verification.unverifiedRoleId)
    : guild.roles.cache.find(r => r.name.toLowerCase() === 'unverified');

  if (!role) {
    role = await guild.roles.create({
      name: 'Unverified',
      color: 0x95A5A6,
      permissions: [],
      reason: 'F.R.I.D.A.Y Verification System',
    });
  }

  await GuildSettings.updateOne(
    { guildId: guild.id },
    { $set: { 'verification.unverifiedRoleId': role.id } }
  );

  const channelsUpdated = await applyUnverifiedPermissions(guild, role.id, gs.verification?.channelId);
  return { role, channelsUpdated };
}

async function setupVerificationChannel(guild) {
  const gs = await GuildSettings.forGuild(guild.id);
  let channel = gs.verification?.channelId
    ? guild.channels.cache.get(gs.verification.channelId)
    : guild.channels.cache.find(c => c.type === ChannelType.GuildText && c.name === 'verify');

  const overwrites = [
    {
      id: guild.roles.everyone.id,
      deny: [PermissionFlagsBits.SendMessages],
      allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.ReadMessageHistory],
    },
    {
      id: guild.members.me.id,
      allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ManageChannels],
    },
  ];

  if (gs.verification?.unverifiedRoleId) {
    overwrites.push({
      id: gs.verification.unverifiedRoleId,
      allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.ReadMessageHistory],
      deny: [PermissionFlagsBits.SendMessages],
    });
  }

  if (!channel) {
    channel = await guild.channels.create({
      name: 'verify',
      type: ChannelType.GuildText,
      permissionOverwrites: overwrites,
      reason: 'F.R.I.D.A.Y Verification System',
    });
  }

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('friday_verify_start')
      .setLabel('Verify')
      .setEmoji('✅')
      .setStyle(ButtonStyle.Success)
  );

  const panel = buildV2Card({
    title: `🛡️ ${guild.name} — Verification`,
    body:
      'Welcome! To protect this community from raids and bots, please verify your account below.\n\n' +
      'Click **Verify** to unlock access to the server.',
    thumbnailUrl: guild.iconURL({ size: 128 }) || null,
    footerText: 'F.R.I.D.A.Y  •  Verification System',
    actionRows: [row],
  });

  const msg = await channel.send(panel);

  await GuildSettings.updateOne(
    { guildId: guild.id },
    {
      $set: {
        'verification.channelId': channel.id,
        'verification.panelMessageId': msg.id,
      },
    }
  );

  if (gs.verification?.unverifiedRoleId) {
    await applyUnverifiedPermissions(guild, gs.verification.unverifiedRoleId, channel.id);
  }

  return { channel, message: msg };
}

async function completeVerification(member) {
  const gs = await GuildSettings.forGuild(member.guild.id);
  const v = gs.verification || {};

  if (v.unverifiedRoleId && member.roles.cache.has(v.unverifiedRoleId)) {
    await member.roles.remove(v.unverifiedRoleId, 'Verified by F.R.I.D.A.Y').catch(() => {});
  }
  if (v.verifiedRoleId) {
    const verifiedRole = member.guild.roles.cache.get(v.verifiedRoleId);
    if (verifiedRole) {
      await member.roles.add(verifiedRole, 'Verified by F.R.I.D.A.Y').catch(() => {});
    }
  }

  await GuildSettings.updateOne(
    { guildId: member.guild.id },
    { $inc: { 'verification.stats.totalVerified': 1 } }
  );

  await VerificationSession.findOneAndUpdate(
    { guildId: member.guild.id, userId: member.id },
    { $set: { verified: true, verifiedAt: new Date() } },
    { upsert: true }
  ).catch(() => {});
}

async function createCaptchaChallenge(guild, userId) {
  const gs = await GuildSettings.forGuild(guild.id);
  const c = gs.verification?.captcha || {};
  const { code, buffer } = generateCaptchaPNG({
    color: c.color || '#5865F2',
    length: c.length || 6,
    lines: c.lines ?? 4,
    sensitive: Boolean(c.sensitive),
    numbers: c.numbers !== false,
  });

  const timeoutSec = c.timeoutSec || 120;
  const expiresAt = new Date(Date.now() + timeoutSec * 1000);

  await VerificationSession.findOneAndUpdate(
    { guildId: guild.id, userId },
    {
      $set: {
        code,
        sensitive: Boolean(c.sensitive),
        expiresAt,
        attempts: 0,
        verified: false,
      },
    },
    { upsert: true }
  );

  const attachment = new AttachmentBuilder(buffer, { name: 'captcha.png' });
  return { code, expiresAt, timeoutSec, attachment };
}

function evaluateAdaptiveRisk(member, strictness = 'medium') {
  const ageDays = (Date.now() - member.user.createdTimestamp) / (1000 * 60 * 60 * 24);
  const hasAvatar = Boolean(member.user.avatar);

  let score = 0;
  if (ageDays < 7) score += 2;
  else if (ageDays < 30) score += 1;
  if (!hasAvatar) score += 1;

  if (strictness === 'high') return score >= 1;   // challenge almost all new/no-avatar accounts
  if (strictness === 'low') return score >= 3;    // only challenge very new + no-avatar accounts
  return score >= 2;                              // medium
}

async function resetVerification(guild) {
  const gs = await GuildSettings.forGuild(guild.id);
  const v = gs.verification || {};

  if (v.unverifiedRoleId) {
    const role = guild.roles.cache.get(v.unverifiedRoleId);
    if (role) await role.delete('Verification reset').catch(() => {});
  }
  if (v.channelId) {
    const ch = guild.channels.cache.get(v.channelId);
    if (ch) await ch.delete('Verification reset').catch(() => {});
  }

  await GuildSettings.updateOne(
    { guildId: guild.id },
    {
      $set: {
        'verification.enabled': false,
        'verification.unverifiedRoleId': null,
        'verification.channelId': null,
        'verification.panelMessageId': null,
      },
    }
  );
}

module.exports = {
  applyUnverifiedPermissions,
  setupUnverifiedRole,
  setupVerificationChannel,
  completeVerification,
  createCaptchaChallenge,
  evaluateAdaptiveRisk,
  resetVerification,
};
