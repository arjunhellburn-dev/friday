import { Schema, model, models } from 'mongoose';

const RoleGivingSchema = new Schema(
  {
    staffRoleId: { type: String, default: null },
    friendRoleId: { type: String, default: null },
    vipRoleId: { type: String, default: null },
    guestRoleId: { type: String, default: null },
    girlRoleId: { type: String, default: null },
    requiredRolePosition: { type: Number, default: 1 },
    logActions: { type: Boolean, default: true },
  },
  { _id: false }
);

const GuildSettingsSchema = new Schema(
  {
    guildId: { type: String, required: true, unique: true, index: true },
    modLogChannelId: { type: String, default: null },
    notifyOnPunish: { type: Boolean, default: true },
    modRolePosition: { type: Number, default: 1 },
    reasonPresets: {
      type: [String],
      default: [
        'Spamming',
        'Hate speech',
        'Harassment',
        'NSFW content',
        'Impersonation',
        'Raiding',
        'Other (specify)',
      ],
    },
    roleGiving: { type: RoleGivingSchema, default: () => ({}) },
    tickets: {
      enabled: { type: Boolean, default: false },
      categoryId: { type: String, default: null },
      logChannelId: { type: String, default: null },
      supportRoleId: { type: String, default: null },
      panelChannelId: { type: String, default: null },
      ticketCount: { type: Number, default: 0 },
      maxOpenPerUser: { type: Number, default: 1 },
      dmTranscript: { type: Boolean, default: true },
      requireModal: { type: Boolean, default: true },
      categories: {
        type: [
          {
            name: { type: String, required: true },
            emoji: { type: String, default: '🎫' },
            description: { type: String, default: 'Open a ticket in this category' },
            supportRoleId: { type: String, default: null },
            categoryId: { type: String, default: null },
          },
        ],
        default: [],
      },
    },
    autoRole: {
      enabled: { type: Boolean, default: false },
      humanRoleIds: { type: [String], default: [] },
      botRoleIds: { type: [String], default: [] },
    },
    suggestions: {
      enabled: { type: Boolean, default: false },
      channelId: { type: String, default: null },
      logChannelId: { type: String, default: null },
      count: { type: Number, default: 0 },
    },
    starboard: {
      enabled: { type: Boolean, default: false },
      channelId: { type: String, default: null },
      threshold: { type: Number, default: 3 },
      emoji: { type: String, default: '⭐' },
      selfStar: { type: Boolean, default: false },
    },
    birthdays: {
      enabled: { type: Boolean, default: false },
      channelId: { type: String, default: null },
      roleId: { type: String, default: null },
      lastCheckedDate: { type: String, default: null },
    },
    joinToCreate: {
      enabled: { type: Boolean, default: false },
      triggerChannelId: { type: String, default: null },
      categoryId: { type: String, default: null },
      defaultName: { type: String, default: "{user}'s VC" },
      userLimit: { type: Number, default: 0 },
    },
    prefix: { type: String, default: '!' },
    welcome: {
      enabled: { type: Boolean, default: false },
      channelId: { type: String, default: null },
      useV2: { type: Boolean, default: false },
      title: { type: String, default: 'Welcome to {server}!' },
      description: {
        type: String,
        default: 'Hey {user}, welcome to **{server}**! You are member **#{memberCount}**.',
      },
      color: { type: String, default: '#5865F2' },
      bannerUrl: { type: String, default: null },
      showThumbnail: { type: Boolean, default: true },
      dmEnabled: { type: Boolean, default: false },
      dmMessage: {
        type: String,
        default: 'Welcome to **{server}**, {user.name}! Enjoy your stay.',
      },
    },
    branding: {
      logoUrl: { type: String, default: null },
      bannerUrl: { type: String, default: null },
      accentColor: { type: String, default: '#5865F2' },
      footerText: { type: String, default: 'F.R.I.D.A.Y' },
    },
    chatCountEnabled: { type: Boolean, default: true },
    skipPrefixChannels: { type: [String], default: [] },
    commandAliases: { type: Map, of: String, default: {} },
    chatChannelId: { type: String, default: null },
    staffManagement: {
      enabled: { type: Boolean, default: false },
      categoryId: { type: String, default: null },
      logChannelId: { type: String, default: null },
      roles: {
        type: [
          {
            key: { type: String, required: true },
            name: { type: String, required: true },
            roleId: { type: String, required: true },
            level: { type: Number, required: true },
          },
        ],
        default: [],
      },
    },
    verification: {
      enabled: { type: Boolean, default: false },
      type: {
        type: String,
        enum: ['button', 'captcha', 'passcode', 'allowlist', 'adaptive', 'webcheck'],
        default: 'button',
      },
      unverifiedRoleId: { type: String, default: null },
      verifiedRoleId: { type: String, default: null },
      channelId: { type: String, default: null },
      panelMessageId: { type: String, default: null },
      captcha: {
        color: { type: String, default: '#5865F2' },
        length: { type: Number, default: 6 },
        lines: { type: Number, default: 4 },
        sensitive: { type: Boolean, default: false },
        numbers: { type: Boolean, default: true },
        timeoutSec: { type: Number, default: 120 },
      },
      adaptive: {
        strictness: { type: String, enum: ['low', 'medium', 'high'], default: 'medium' },
      },
      webcheck: {
        blockVpn: { type: Boolean, default: true },
        altAction: { type: String, enum: ['block', 'kick', 'ban', 'log'], default: 'block' },
      },
      passcodes: { type: [String], default: [] },
      allowlist: { type: [String], default: [] },
      stats: {
        totalVerified: { type: Number, default: 0 },
        totalFailed: { type: Number, default: 0 },
        totalBlocked: { type: Number, default: 0 },
      },
    },
    auditLogs: {
      enabled: { type: Boolean, default: false },
      channelId: { type: String, default: null },
      logDeletes: { type: Boolean, default: true },
      logEdits: { type: Boolean, default: true },
    },
  },
  { timestamps: true }
);

export const GuildSettings =
  models.GuildSettings ?? model('GuildSettings', GuildSettingsSchema);
