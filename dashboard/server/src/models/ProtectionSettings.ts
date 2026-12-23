import { Schema, model, models } from 'mongoose';

const ThresholdSchema = new Schema(
  {
    count: { type: Number, default: 3 },
    window: { type: Number, default: 10000 },
  },
  { _id: false }
);

const PunishmentStepSchema = new Schema(
  {
    infractions: { type: Number, required: true },
    type: { type: String, enum: ['warn', 'mute', 'kick', 'ban'], default: 'warn' },
    duration: { type: Number, default: null },
  },
  { _id: false }
);

const AntiNukeSchema = new Schema(
  {
    enabled: { type: Boolean, default: false },
    whitelist: { type: [String], default: [] },
    punishment: { type: String, enum: ['ban', 'kick', 'strip_roles'], default: 'ban' },
    thresholds: {
      channelDelete: { type: ThresholdSchema, default: () => ({ count: 2, window: 10000 }) },
      channelCreate: { type: ThresholdSchema, default: () => ({ count: 4, window: 10000 }) },
      roleDelete: { type: ThresholdSchema, default: () => ({ count: 2, window: 10000 }) },
      roleCreate: { type: ThresholdSchema, default: () => ({ count: 4, window: 10000 }) },
      ban: { type: ThresholdSchema, default: () => ({ count: 5, window: 15000 }) },
      kick: { type: ThresholdSchema, default: () => ({ count: 5, window: 15000 }) },
      webhookCreate: { type: ThresholdSchema, default: () => ({ count: 3, window: 15000 }) },
      dangerousPermission: { type: ThresholdSchema, default: () => ({ count: 2, window: 10000 }) },
      botAdd: { type: ThresholdSchema, default: () => ({ count: 2, window: 60000 }) },
    },
    logChannelId: { type: String, default: null },
  },
  { _id: false }
);

const AntiSpamSchema = new Schema(
  {
    enabled: { type: Boolean, default: false },
    whitelist: { type: [String], default: [] },
    exemptRoles: { type: [String], default: [] },
    exemptChannels: { type: [String], default: [] },
    punishments: {
      type: [PunishmentStepSchema],
      default: () => [
        { infractions: 1, type: 'warn', duration: null },
        { infractions: 2, type: 'mute', duration: 5 * 60000 },
        { infractions: 3, type: 'mute', duration: 30 * 60000 },
        { infractions: 4, type: 'kick', duration: null },
        { infractions: 5, type: 'ban', duration: null },
      ],
    },
    infractionDecayMs: { type: Number, default: 3_600_000 },
    thresholds: {
      messageRate: { type: ThresholdSchema, default: () => ({ count: 7, window: 5000 }) },
      duplicates: { type: ThresholdSchema, default: () => ({ count: 3, window: 10000 }) },
      mentionsPerMsg: { type: Number, default: 5 },
      emojisPerMsg: { type: Number, default: 15 },
      linksPerMsg: { type: Number, default: 3 },
      newlinesPerMsg: { type: Number, default: 10 },
      charRepeat: { type: Number, default: 20 },
      attachments: { type: ThresholdSchema, default: () => ({ count: 5, window: 10000 }) },
      inviteLinks: { type: Boolean, default: true },
    },
    deleteMessages: { type: Boolean, default: true },
    logChannelId: { type: String, default: null },
  },
  { _id: false }
);

const WordBlacklistEntrySchema = new Schema(
  {
    pattern: { type: String, required: true },
    matchType: { type: String, enum: ['exact', 'contains', 'regex'], default: 'contains' },
    severity: { type: String, enum: ['low', 'medium', 'high', 'critical'], default: 'medium' },
    action: { type: String, enum: ['delete', 'warn', 'mute', 'kick', 'ban'], default: 'delete' },
    duration: { type: Number, default: null },
    addedBy: { type: String, default: 'dashboard' },
  },
  { _id: false }
);

const WordBlacklistSchema = new Schema(
  {
    enabled: { type: Boolean, default: false },
    exemptRoles: { type: [String], default: [] },
    exemptChannels: { type: [String], default: [] },
    entries: { type: [WordBlacklistEntrySchema], default: [] },
    logChannelId: { type: String, default: null },
  },
  { _id: false }
);

const ProtectionSettingsSchema = new Schema(
  {
    guildId: { type: String, required: true, unique: true, index: true },
    antiNuke: { type: AntiNukeSchema, default: () => ({}) },
    antiSpam: { type: AntiSpamSchema, default: () => ({}) },
    wordBlacklist: { type: WordBlacklistSchema, default: () => ({}) },
  },
  { timestamps: true }
);

export const ProtectionSettings =
  models.ProtectionSettings ?? model('ProtectionSettings', ProtectionSettingsSchema);
