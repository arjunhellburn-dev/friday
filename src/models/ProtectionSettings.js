// ─────────────────────────────────────────────────────────────
//  src/models/ProtectionSettings.js  —  Unified Protection Config
//
//  WHY one model for all three systems?
//  ─────────────────────────────────────
//  Each protection system needs its own configuration blob, but
//  they all live on a per-guild basis.  Storing three separate
//  collection documents per guild (one for anti-nuke, one for
//  anti-spam, one for blacklist) would mean three DB reads on
//  every message event.  A single document means one read, and
//  Mongoose will cache the result with lean() queries.
//
//  The tradeoff is that the schema is larger.  We manage that
//  by using sub-schemas so each system's config block stays
//  self-contained and readable.
//
//  DEFAULT VALUES PHILOSOPHY:
//  All thresholds are set conservatively out of the box —
//  low enough to catch obvious attackers, high enough that
//  legitimate fast-typing users or bots doing bulk operations
//  don't get caught.  Every server should tune these after
//  observing their own traffic patterns.
// ─────────────────────────────────────────────────────────────

const { Schema, model, models } = require('mongoose');

// ── Reusable sub-schemas ───────────────────────────────────────

// A "sliding window threshold" is the most common config pattern
// in rate-limiting systems.  It means: "if X events occur within
// Y milliseconds, trigger the rule."
const ThresholdSchema = new Schema({
  count:  { type: Number, default: 3   },  // number of events
  window: { type: Number, default: 10000 }, // time window in ms
}, { _id: false });

// An escalating punishment: after `infractions` infractions,
// apply `type` punishment with optional `duration` (for mutes).
const PunishmentStepSchema = new Schema({
  infractions: { type: Number, required: true },
  type:        { type: String, enum: ['warn', 'mute', 'kick', 'ban'], default: 'warn' },
  duration:    { type: Number, default: null }, // ms, null = permanent for bans
}, { _id: false });

// ── Anti-Nuke sub-schema ───────────────────────────────────────
//
// Anti-nuke protects the server's STRUCTURE — channels, roles,
// bans, webhooks.  These are the things a malicious admin or
// compromised bot account would attack to destroy or disfigure
// a server (a "nuke").
//
// Each action type gets its own threshold because:
//   • Deleting 3 channels in 10s is catastrophic.
//   • Banning 5 users in 10s might just be a mod cleanup.
// Separate thresholds let server owners tune each independently.
const AntiNukeSchema = new Schema({
  enabled:      { type: Boolean, default: false },
  whitelist:    { type: [String], default: [] }, // trusted user IDs
  punishment:   { type: String, enum: ['ban', 'kick', 'strip_roles'], default: 'ban' },

  // Individual thresholds per destructive action type.
  thresholds: {
    channelDelete:         { type: ThresholdSchema, default: () => ({ count: 2,  window: 10000 }) },
    channelCreate:         { type: ThresholdSchema, default: () => ({ count: 4,  window: 10000 }) },
    roleDelete:            { type: ThresholdSchema, default: () => ({ count: 2,  window: 10000 }) },
    roleCreate:            { type: ThresholdSchema, default: () => ({ count: 4,  window: 10000 }) },
    ban:                   { type: ThresholdSchema, default: () => ({ count: 5,  window: 15000 }) },
    kick:                  { type: ThresholdSchema, default: () => ({ count: 5,  window: 15000 }) },
    webhookCreate:         { type: ThresholdSchema, default: () => ({ count: 3,  window: 15000 }) },
    // "Dangerous permission" means adding Administrator, ManageGuild,
    // ManageRoles, or ManageWebhooks to a role.  One such edit isn't
    // necessarily malicious; multiple in quick succession is a red flag.
    dangerousPermission:   { type: ThresholdSchema, default: () => ({ count: 2,  window: 10000 }) },
    botAdd:                { type: ThresholdSchema, default: () => ({ count: 2,  window: 60000 }) },
  },

  // Channel to send anti-nuke alert embeds.
  // Falls back to the guild's general mod-log channel if null.
  logChannelId: { type: String, default: null },
}, { _id: false });

// ── Anti-Spam sub-schema ───────────────────────────────────────
//
// Anti-spam protects the server's CONVERSATION — it prevents
// individual users from flooding channels.  Because spam looks
// very different in different communities (a gaming server vs
// a coding help server), almost every parameter is configurable.
//
// The `punishments` array is intentionally ordered by severity
// so the service can walk through it to find the matching step.
// Example: warn on 1st infraction, mute 5min on 2nd, kick on 3rd.
const AntiSpamSchema = new Schema({
  enabled:       { type: Boolean, default: false },
  whitelist:     { type: [String], default: [] }, // trusted user IDs
  exemptRoles:   { type: [String], default: [] }, // role IDs that bypass spam checks
  exemptChannels:{ type: [String], default: [] }, // channel IDs (e.g. bot-commands)

  // Escalating punishment ladder.
  punishments: {
    type:    [PunishmentStepSchema],
    default: () => [
      { infractions: 1, type: 'warn',  duration: null         },
      { infractions: 2, type: 'mute',  duration: 5  * 60000   }, // 5 min
      { infractions: 3, type: 'mute',  duration: 30 * 60000   }, // 30 min
      { infractions: 4, type: 'kick',  duration: null         },
      { infractions: 5, type: 'ban',   duration: null         },
    ],
  },

  // How long (ms) before a user's infraction counter resets.
  // 3600000 = 1 hour.  Set higher for stricter servers.
  infractionDecayMs: { type: Number, default: 3_600_000 },

  // Individual spam detection thresholds.
  thresholds: {
    // X messages in Y ms → message flood
    messageRate:    { type: ThresholdSchema, default: () => ({ count: 7,  window: 5000  }) },
    // X identical (or near-identical) messages in Y ms → copy-paste spam
    duplicates:     { type: ThresholdSchema, default: () => ({ count: 3,  window: 10000 }) },
    // More than X @user mentions in a single message → mention spam
    mentionsPerMsg: { type: Number, default: 5  },
    // More than X emojis in a single message → emoji spam
    emojisPerMsg:   { type: Number, default: 15 },
    // More than X links in a single message → link spam
    linksPerMsg:    { type: Number, default: 3  },
    // More than X newlines in a single message → wall-of-text spam
    newlinesPerMsg: { type: Number, default: 10 },
    // Single character repeated X+ times → "aaaaaaaaaa" spam
    charRepeat:     { type: Number, default: 20 },
    // More than X attachments in Y ms → attachment spam
    attachments:    { type: ThresholdSchema, default: () => ({ count: 5,  window: 10000 }) },
    // Discord invite links — 0 to disable
    inviteLinks:    { type: Boolean, default: true }, // flag any discord.gg link
  },

  // Whether to auto-delete the offending message (true recommended).
  deleteMessages: { type: Boolean, default: true },

  logChannelId: { type: String, default: null },
}, { _id: false });

// ── Word Blacklist sub-schema ──────────────────────────────────
//
// The blacklist system catches specific words, phrases, or
// patterns.  Each entry has its own severity so "mild insult"
// and "slur" can have different consequences without requiring
// two separate configuration passes.
//
// Pattern types:
//   'exact'    — whole-word case-insensitive match ("bad" won't
//                match "badge" but will match "Bad" and "BAD")
//   'contains' — substring match anywhere in the message
//   'regex'    — full regular expression (powerful but dangerous;
//                a bad regex can cause catastrophic backtracking)
//   'wildcard' — shell-style glob: "b*d" matches "bad", "board"
//                We convert these to regex internally.
const BlacklistWordSchema = new Schema({
  pattern:     { type: String, required: true },
  type:        { type: String, enum: ['exact', 'contains', 'wildcard', 'regex'], default: 'contains' },
  severity:    { type: String, enum: ['warn', 'mute', 'kick', 'ban'], default: 'warn' },
  muteDuration:{ type: Number, default: 10 * 60000 }, // 10 min default for mute severity
  addedBy:     { type: String, default: null }, // moderator user ID
  addedAt:     { type: Date,   default: Date.now },
  // Custom reason shown in the mod log.  Defaults to "Blacklisted word/phrase detected."
  reason:      { type: String, default: null },
}, { _id: true }); // keep _id so we can remove entries by ID

const WordBlacklistSchema = new Schema({
  enabled:        { type: Boolean, default: false },
  whitelist:      { type: [String], default: [] }, // trusted user IDs
  exemptRoles:    { type: [String], default: [] },
  exemptChannels: { type: [String], default: [] },
  words:          { type: [BlacklistWordSchema], default: [] },
  // Whether to delete the offending message before punishing.
  deleteMessages: { type: Boolean, default: true },
  logChannelId:   { type: String, default: null },
}, { _id: false });

// ── Anti-Link sub-schema ───────────────────────────────────────
//
//  The anti-link system works in one of three operating modes,
//  chosen to suit the strictness level of any server:
//
//    'all'       — every detected URL is blocked, period.
//                  Use on study servers, children's servers, or
//                  any community that wants zero external links.
//
//    'whitelist' — all URLs are blocked EXCEPT those whose domain
//                  appears in allowedDomains.  The strictest of the
//                  two "selective" modes: start from zero and
//                  explicitly permit each trusted source.
//
//    'blacklist' — URLs are allowed EXCEPT those whose domain
//                  appears in blockedDomains.  The most permissive
//                  mode: links flow freely unless a domain is named.
//                  Good for blocking known phishing/scam domains.
//
//  Domain matching uses normalised comparison — the www. prefix is
//  stripped and case is folded before comparison, so adding
//  "youtube.com" to the allow-list will also allow
//  "www.youtube.com" and "m.youtube.com".  Subdomain matching is
//  intentional: if you trust a domain you typically trust all its
//  subdomains.
//
//  punishment controls what happens AFTER the message is deleted:
//    'delete_only' — silent removal, no infraction record
//    'warn'        — infraction record + optional DM
//    'mute'        — timeout for muteDuration ms
//    'kick'        — remove from server
//    'ban'         — permanent ban
const AntiLinkSchema = new Schema({
  enabled:        { type: Boolean, default: false },

  // Operating mode — see description above.
  mode: {
    type:    String,
    enum:    ['all', 'whitelist', 'blacklist'],
    default: 'all',
  },

  // Domains that are ALWAYS allowed (whitelist mode) or
  // ALWAYS blocked (blacklist mode).
  // Store without protocol: 'youtube.com', 'discord.gg', etc.
  allowedDomains: { type: [String], default: [] },
  blockedDomains: { type: [String], default: [] },

  // Trusted user IDs — these users' messages are never scanned.
  whitelist:      { type: [String], default: [] },
  exemptRoles:    { type: [String], default: [] },
  exemptChannels: { type: [String], default: [] },

  // What action to take after deleting the offending message.
  punishment: {
    type:    String,
    enum:    ['delete_only', 'warn', 'mute', 'kick', 'ban'],
    default: 'delete_only',
  },

  // Duration of timeout when punishment is 'mute'. Null = use
  // Discord's maximum (28 days) as a "near-permanent" mute.
  muteDuration: { type: Number, default: 10 * 60_000 }, // 10 min

  // Whether to also inspect Discord's auto-generated link embeds.
  // A message can contain a bare URL that Discord renders as an
  // embed card — checking message.embeds catches this case when
  // the original text was already deleted by another bot or when
  // a user sends only a URL with no surrounding text.
  checkEmbeds: { type: Boolean, default: true },

  // Send an ephemeral-style DM to the user explaining why their
  // message was removed.  Helps new members understand the rules
  // rather than feeling silently censored.
  notifyUser: { type: Boolean, default: true },

  logChannelId: { type: String, default: null },
}, { _id: false });

// ── Root schema ────────────────────────────────────────────────

const ProtectionSettingsSchema = new Schema({
  guildId:       { type: String, required: true, unique: true, index: true },
  antiNuke:      { type: AntiNukeSchema,      default: () => ({}) },
  antiSpam:      { type: AntiSpamSchema,      default: () => ({}) },
  wordBlacklist: { type: WordBlacklistSchema,  default: () => ({}) },
  antiLink:      { type: AntiLinkSchema,       default: () => ({}) },
}, { timestamps: true });

// ── Static: fetch or create for a guild ───────────────────────
// Using upsert:true so the first access auto-creates a
// document with sensible defaults — no manual seeding required.
ProtectionSettingsSchema.statics.forGuild = async function(guildId) {
  return this.findOneAndUpdate(
    { guildId },
    { $setOnInsert: { guildId } },
    { upsert: true, new: true }
  );
};

module.exports = models.ProtectionSettings ??
  model('ProtectionSettings', ProtectionSettingsSchema);