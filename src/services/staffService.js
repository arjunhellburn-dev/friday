const { ChannelType, PermissionFlagsBits } = require('discord.js');
const GuildSettings = require('../models/GuildSettings');
const StaffRecord = require('../models/StaffRecord');
const { buildV2Card } = require('../utils/v2ComponentBuilder');

const STAFF_TIERS = [
  {
    key: 'trial_mod',
    name: '🌱 Trial Mod',
    level: 1,
    color: 0x2ECC71,
    permissions: [
      PermissionFlagsBits.ViewAuditLog,
      PermissionFlagsBits.ModerateMembers,
      PermissionFlagsBits.ManageMessages,
    ],
  },
  {
    key: 'support_staff',
    name: '🎫 Support Staff',
    level: 2,
    color: 0x3498DB,
    permissions: [
      PermissionFlagsBits.ManageThreads,
      PermissionFlagsBits.ManageMessages,
    ],
  },
  {
    key: 'moderator',
    name: '🔨 Moderator',
    level: 3,
    color: 0x9B59B6,
    permissions: [
      PermissionFlagsBits.KickMembers,
      PermissionFlagsBits.ModerateMembers,
      PermissionFlagsBits.ManageMessages,
      PermissionFlagsBits.MuteMembers,
      PermissionFlagsBits.MoveMembers,
    ],
  },
  {
    key: 'senior_mod',
    name: '⚔️ Senior Moderator',
    level: 4,
    color: 0xE67E22,
    permissions: [
      PermissionFlagsBits.BanMembers,
      PermissionFlagsBits.KickMembers,
      PermissionFlagsBits.ModerateMembers,
      PermissionFlagsBits.ManageMessages,
      PermissionFlagsBits.ManageChannels,
      PermissionFlagsBits.MuteMembers,
      PermissionFlagsBits.MoveMembers,
    ],
  },
  {
    key: 'head_admin',
    name: '🛡️ Head Admin',
    level: 5,
    color: 0xE74C3C,
    permissions: [PermissionFlagsBits.Administrator],
  },
  {
    key: 'management',
    name: '👑 Management',
    level: 6,
    color: 0xF1C40F,
    permissions: [PermissionFlagsBits.Administrator],
  },
];

async function provisionStaffRoles(guild) {
  const gs = await GuildSettings.forGuild(guild.id);
  const savedRoles = [];

  for (const tier of STAFF_TIERS) {
    let existing = guild.roles.cache.find(
      r => r.name.toLowerCase() === tier.name.toLowerCase() || r.name.toLowerCase().includes(tier.key.replace('_', ' '))
    );

    if (!existing) {
      existing = await guild.roles.create({
        name: tier.name,
        color: tier.color,
        hoist: true,
        mentionable: true,
        permissions: tier.permissions,
        reason: 'F.R.I.D.A.Y Staff Management Setup',
      });
    }

    savedRoles.push({
      key: tier.key,
      name: existing.name,
      roleId: existing.id,
      level: tier.level,
    });
  }

  await GuildSettings.updateOne(
    { guildId: guild.id },
    {
      $set: {
        'staffManagement.enabled': true,
        'staffManagement.roles': savedRoles,
        'roleGiving.staffRoleId': gs.roleGiving?.staffRoleId || savedRoles.find(r => r.key === 'moderator')?.roleId || null,
        'tickets.supportRoleId': gs.tickets?.supportRoleId || savedRoles.find(r => r.key === 'support_staff')?.roleId || null,
      },
    }
  );

  return savedRoles;
}

async function provisionStaffChannels(guild) {
  const gs = await GuildSettings.forGuild(guild.id);
  const staffRoles = gs.staffManagement?.roles || [];

  const overwrites = [
    { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
    {
      id: guild.members.me.id,
      allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.ManageChannels,
        PermissionFlagsBits.Connect,
      ],
    },
  ];

  for (const sr of staffRoles) {
    if (guild.roles.cache.has(sr.roleId)) {
      overwrites.push({
        id: sr.roleId,
        allow: [
          PermissionFlagsBits.ViewChannel,
          PermissionFlagsBits.SendMessages,
          PermissionFlagsBits.ReadMessageHistory,
          PermissionFlagsBits.Connect,
          PermissionFlagsBits.Speak,
        ],
      });
    }
  }

  let category = gs.staffManagement?.categoryId
    ? guild.channels.cache.get(gs.staffManagement.categoryId)
    : guild.channels.cache.find(c => c.type === ChannelType.GuildCategory && c.name.includes('STAFF AREA'));

  if (!category) {
    category = await guild.channels.create({
      name: '🛡️ STAFF AREA',
      type: ChannelType.GuildCategory,
      permissionOverwrites: overwrites,
    });
  }

  const channelSpecs = [
    { name: 'staff-announcements', type: ChannelType.GuildText, key: 'announcements' },
    { name: 'staff-chat',          type: ChannelType.GuildText, key: 'chat' },
    { name: 'staff-commands',      type: ChannelType.GuildText, key: 'commands' },
    { name: 'mod-logs',            type: ChannelType.GuildText, key: 'modLogs' },
    { name: 'ticket-logs',         type: ChannelType.GuildText, key: 'ticketLogs' },
    { name: 'staff-notes',         type: ChannelType.GuildText, key: 'staffNotes' },
    { name: '🔊 Staff Lounge',     type: ChannelType.GuildVoice, key: 'voice' },
  ];

  const createdChannels = {};
  for (const spec of channelSpecs) {
    let ch = guild.channels.cache.find(
      c => c.parentId === category.id && c.name.toLowerCase() === spec.name.toLowerCase()
    );
    if (!ch) {
      ch = await guild.channels.create({
        name: spec.name,
        type: spec.type,
        parent: category.id,
        permissionOverwrites: overwrites,
      });
    }
    createdChannels[spec.key] = ch;
  }

  await GuildSettings.updateOne(
    { guildId: guild.id },
    {
      $set: {
        'staffManagement.enabled': true,
        'staffManagement.categoryId': category.id,
        'staffManagement.logChannelId': createdChannels.staffNotes.id,
        modLogChannelId: gs.modLogChannelId || createdChannels.modLogs.id,
        'tickets.logChannelId': gs.tickets?.logChannelId || createdChannels.ticketLogs.id,
      },
    }
  );

  return { category, channels: createdChannels };
}

async function logStaffAction(guild, title, body) {
  const gs = await GuildSettings.findOne({ guildId: guild.id }).select('staffManagement.logChannelId').lean().catch(() => null);
  const logId = gs?.staffManagement?.logChannelId;
  if (!logId) return;
  const ch = guild.channels.cache.get(logId);
  if (ch?.isTextBased()) {
    await ch.send(buildV2Card({ title, body, footerText: 'F.R.I.D.A.Y  •  Staff Management' })).catch(() => {});
  }
}

async function getMemberStaffTier(member, configuredRoles) {
  const sorted = [...configuredRoles].sort((a, b) => b.level - a.level);
  return sorted.find(r => member.roles.cache.has(r.roleId)) || null;
}

async function getOrCreateStaffRecord(guildId, userId) {
  return StaffRecord.findOneAndUpdate(
    { guildId, userId },
    { $setOnInsert: { guildId, userId } },
    { upsert: true, new: true }
  );
}

module.exports = {
  STAFF_TIERS,
  provisionStaffRoles,
  provisionStaffChannels,
  logStaffAction,
  getMemberStaffTier,
  getOrCreateStaffRecord,
};
