// ─────────────────────────────────────────────────────────────
//  src/models/GuildSettings.js  —  Per-Guild Configuration
//
//  Rather than hard-coding every setting in .env (which would
//  make the bot single-server only), we store per-guild config
//  in MongoDB.  This lets server admins customise behaviour
//  through future /config commands without a bot restart.
//
//  The document is upserted (created if missing, updated if
//  present) whenever a setting changes, so there is never a
//  need to manually seed the collection.
// ─────────────────────────────────────────────────────────────

const { Schema, model, models } = require('mongoose');

// ── Role Giving sub-schema ────────────────────────────────────
//
//  Maps each named category (staff, friend, vip, guest, girl)
//  to a real Discord role ID in this guild.  Admins configure
//  these mappings once via /roleconfig; after that, staff use
//  the shorthand commands (/staff @user etc.) without ever
//  needing to know or type the actual role ID.
//
//  WHY store IDs rather than names?
//  Role names can be changed by any admin at any time.  Role IDs
//  are permanent — they survive renames, server transfers, and
//  permission changes.  Always reference Discord entities by ID.
//
//  roleGivingPermission controls who can use the role-giving
//  commands.  It mirrors modRolePosition — the number is the
//  minimum role *position* required.  Defaults to 1 so that
//  any non-default role can assign roles, matching the pattern
//  already used for moderation commands.
const RoleGivingSchema = new Schema({
  staffRoleId:  { type: String, default: null },
  friendRoleId: { type: String, default: null },
  vipRoleId:    { type: String, default: null },
  guestRoleId:  { type: String, default: null },
  girlRoleId:   { type: String, default: null },

  // Minimum role position needed to USE the role-giving commands.
  // Set higher to restrict to senior staff only.
  requiredRolePosition: { type: Number, default: 1 },

  // Whether to post a log embed to the mod-log channel when a
  // role is given or removed.  Useful to have an audit trail
  // but some servers prefer to keep it quiet.
  logActions: { type: Boolean, default: true },
}, { _id: false });

const GuildSettingsSchema = new Schema(
  {
    guildId: {
      type:     String,
      required: true,
      unique:   true,   // one document per guild
      index:    true,
    },

    // Channel where F.R.I.D.A.Y posts moderation log embeds.
    // Falls back to process.env.MOD_LOG_CHANNEL_ID if not set.
    modLogChannelId: {
      type:    String,
      default: null,
    },

    // Whether to DM users when they are punished.
    notifyOnPunish: {
      type:    Boolean,
      default: true,
    },

    // The lowest role *position* that may use mod commands.
    // Role positions are integers assigned by Discord (higher = more powerful).
    modRolePosition: {
      type:    Number,
      default: 1,
    },

    // Preset reasons shown in the select menu during moderation flows.
    // Server admins can populate this via a future /config command.
    reasonPresets: {
      type:    [String],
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

    // ── Role Giving configuration ─────────────────────────
    // Populated by /roleconfig.  All fields default to null
    // so the bot can detect "not configured yet" gracefully.
    roleGiving: {
      type:    RoleGivingSchema,
      default: () => ({}),
    },

    // ── Community Management configurations ───────────────
    tickets: {
      enabled:        { type: Boolean, default: false },
      categoryId:     { type: String,  default: null },
      logChannelId:   { type: String,  default: null },
      supportRoleId:  { type: String,  default: null },
      panelChannelId: { type: String,  default: null },
      ticketCount:    { type: Number,  default: 0 },
      maxOpenPerUser: { type: Number,  default: 1 },
      dmTranscript:   { type: Boolean, default: true },
      requireModal:   { type: Boolean, default: true },
      categories:     {
        type: [{
          name:          { type: String, required: true },
          emoji:         { type: String, default: '🎫' },
          description:   { type: String, default: 'Open a ticket in this category' },
          supportRoleId: { type: String, default: null },
          categoryId:    { type: String, default: null },
        }],
        default: [],
      },
    },

    autoRole: {
      enabled:      { type: Boolean,  default: false },
      humanRoleIds: { type: [String], default: [] },
      botRoleIds:   { type: [String], default: [] },
    },

    suggestions: {
      enabled:      { type: Boolean, default: false },
      channelId:    { type: String,  default: null },
      logChannelId: { type: String,  default: null },
      count:        { type: Number,  default: 0 },
    },

    starboard: {
      enabled:   { type: Boolean, default: false },
      channelId: { type: String,  default: null },
      threshold: { type: Number,  default: 3 },
      emoji:     { type: String,  default: '⭐' },
      selfStar:  { type: Boolean, default: false },
    },

    birthdays: {
      enabled:         { type: Boolean, default: false },
      channelId:       { type: String,  default: null },
      roleId:          { type: String,  default: null },
      lastCheckedDate: { type: String,  default: null }, // YYYY-MM-DD
    },

    joinToCreate: {
      enabled:          { type: Boolean, default: false },
      triggerChannelId: { type: String,  default: null },
      categoryId:       { type: String,  default: null },
      defaultName:      { type: String,  default: "{user}'s VC" },
      userLimit:        { type: Number,  default: 0 },
    },

    // ── Custom Prefix ─────────────────────────────────────
    prefix: {
      type:    String,
      default: '!',
    },

    // ── Welcome System ────────────────────────────────────
    welcome: {
      enabled:       { type: Boolean, default: false },
      channelId:     { type: String,  default: null },
      pingRoleId:    { type: String,  default: null },
      useV2:         { type: Boolean, default: true },
      title:         { type: String,  default: 'Welcome to {server}!' },
      description:   { type: String,  default: 'Glad to have you here, **{user.name}**.' },
      color:         { type: String,  default: '#2f1c1d' },
      bannerUrl:     { type: String,  default: null },
      showThumbnail: { type: Boolean, default: true },
      dmEnabled:     { type: Boolean, default: false },
      dmMessage:     { type: String,  default: 'Welcome to **{server}**, {user.name}! Enjoy your stay.' },
    },

    // ── Custom Logo & Banner (Per-Guild Branding) ─────────
    branding: {
      logoUrl:     { type: String, default: null },
      bannerUrl:   { type: String, default: null },
      accentColor: { type: String, default: '#5865F2' },
      footerText:  { type: String, default: 'F.R.I.D.A.Y' },
    },

    // ── Extras & Utilities ────────────────────────────────
    chatCountEnabled:   { type: Boolean,  default: true },
    skipPrefixChannels: { type: [String], default: [] },
    commandAliases:     { type: Map, of: String, default: {} },
    chatChannelId:      { type: String,   default: null },

    // ── Staff Management ──────────────────────────────────
    staffManagement: {
      enabled:                   { type: Boolean, default: false },
      categoryId:                { type: String,  default: null },
      logChannelId:              { type: String,  default: null },
      inactivityReminderEnabled: { type: Boolean, default: false },
      inactivityDays:            { type: Number,  default: 3 },
      reminderChannelId:         { type: String,  default: null },
      lastInactivityReminderAt:  { type: Date,    default: null },
      roles: {
        type: [{
          key:    { type: String, required: true },
          name:   { type: String, required: true },
          roleId: { type: String, required: true },
          level:  { type: Number, required: true },
        }],
        default: [],
      },
    },

    // ── Verification System ───────────────────────────────
    verification: {
      enabled:          { type: Boolean, default: false },
      type:             { type: String,  enum: ['button', 'captcha', 'passcode', 'allowlist', 'adaptive', 'webcheck'], default: 'button' },
      unverifiedRoleId: { type: String,  default: null },
      verifiedRoleId:   { type: String,  default: null },
      channelId:        { type: String,  default: null },
      panelMessageId:   { type: String,  default: null },
      captcha: {
        color:      { type: String,  default: '#5865F2' },
        length:     { type: Number,  default: 6 },
        lines:      { type: Number,  default: 4 },
        sensitive:  { type: Boolean, default: false },
        numbers:    { type: Boolean, default: true },
        timeoutSec: { type: Number,  default: 120 },
      },
      adaptive: {
        strictness: { type: String, enum: ['low', 'medium', 'high'], default: 'medium' },
      },
      webcheck: {
        blockVpn:  { type: Boolean, default: true },
        altAction: { type: String,  enum: ['block', 'kick', 'ban', 'log'], default: 'block' },
      },
      passcodes: { type: [String], default: [] },
      allowlist: { type: [String], default: [] },
      stats: {
        totalVerified: { type: Number, default: 0 },
        totalFailed:   { type: Number, default: 0 },
        totalBlocked:  { type: Number, default: 0 },
      },
    },
    auditLogs: {
      enabled:    { type: Boolean, default: false },
      channelId:  { type: String, default: null },
      logDeletes: { type: Boolean, default: true },
      logEdits:   { type: Boolean, default: true },
    },

    // ── Leveling & Rank System (Tiko-style) ───────────────
    leveling: {
      enabled:         { type: Boolean, default: true },
      announceChannel: { type: String,  default: null }, // null = current channel
      announceEnabled: { type: Boolean, default: true },
      cooldownSeconds: { type: Number,  default: 60 },
      minXp:           { type: Number,  default: 15 },
      maxXp:           { type: Number,  default: 25 },
      boosterMult:     { type: Number,  default: 1.5 },
      ignoredChannels: { type: [String], default: [] },
      roleRewards:     {
        type: [
          {
            level:  { type: Number, required: true },
            roleId: { type: String, required: true },
          },
        ],
        default: [],
      },
    },

    // ── Chat Reviver System ───────────────────────────────
    revive: {
      enabled:          { type: Boolean, default: false },
      channelId:        { type: String,  default: null },
      roleId:           { type: String,  default: null },
      cooldownMinutes:  { type: Number,  default: 30 },
      autoInactivityMin:{ type: Number,  default: 0 }, // 0 = manual only
      lastReviveAt:     { type: Date,    default: null },
      lastActivityAt:   { type: Date,    default: null },
    },

    // ── Server Booster Announcements ──────────────────────
    boost: {
      enabled:     { type: Boolean, default: false },
      channelId:   { type: String,  default: null },
      message:     { type: String,  default: 'Thank you {user} for boosting **{server}**! We now have **{boostCount}** boosts!' },
      color:       { type: String,  default: '#f47fff' },
      cashReward:  { type: Number,  default: 500 },
    },

    // ── Disboard Bump Reminder ────────────────────────────
    bump: {
      enabled:        { type: Boolean, default: false },
      channelId:      { type: String,  default: null },
      roleId:         { type: String,  default: null },
      cashReward:     { type: Number,  default: 250 },
      nextReminderAt: { type: Date,    default: null },
      reminded:       { type: Boolean, default: true },
    },
  },
  { timestamps: true }
);

// ── Static helper: fetch or create settings for a guild ───────
//
// Using findOneAndUpdate with upsert:true is safer than a
// separate find → save pattern because it's a single atomic
// operation — no race condition if two events fire simultaneously
// for a brand-new guild.
GuildSettingsSchema.statics.forGuild = async function (guildId) {
  return this.findOneAndUpdate(
    { guildId },
    { $setOnInsert: { guildId } }, // only write on INSERT, not every read
    { upsert: true, new: true }
  );
};

module.exports = models.GuildSettings ?? model('GuildSettings', GuildSettingsSchema);