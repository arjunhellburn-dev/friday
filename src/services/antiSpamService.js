// ─────────────────────────────────────────────────────────────
//  src/services/antiSpamService.js  —  Message Spam Protection
//
//  DETECTION VECTORS:
//  This service checks every message against 8 spam signals:
//    1. Message Rate    — too many messages too quickly
//    2. Duplicates      — same content copy-pasted repeatedly
//    3. Mention Spam    — @pinging too many users in one message
//    4. Emoji Spam      — flooding with emoji characters
//    5. Link Spam       — too many URLs in one message
//    6. Newline Spam    — wall-of-text formatting abuse
//    7. Character Repeat— "aaaaaaaaaaaaaaaa" keyboard smashing
//    8. Attachment Spam — uploading too many files rapidly
//    9. Invite Links    — posting discord.gg invite URLs (optional)
//
//  SINGLE-PUNISHMENT GUARANTEE:
//  A single message can technically violate multiple detectors
//  at once (e.g. a message with 20 emojis AND 5 mentions AND
//  a discord.gg link).  We use a Set called `punishedThisCycle`
//  keyed by message ID to ensure each message results in at
//  most one punishment, even if 5 detectors all fire.
//
//  ESCALATION MODEL:
//  Each user has an infraction counter.  The punishment for
//  infraction #1 might be a warn, #2 a short mute, #3 a kick.
//  Infractions decay after `infractionDecayMs` so well-behaved
//  users effectively get a clean slate after some quiet time.
//
//  PERFORMANCE CONSIDERATIONS:
//  This function runs on EVERY message in the guild.  We avoid
//  any async operations (DB reads) in the hot path — all config
//  is cached in `settingsCache` and refreshed every 5 minutes.
//  Only the punishment step (rare) touches the database.
// ─────────────────────────────────────────────────────────────

const ProtectionSettings = require('../models/ProtectionSettings');
const automodService     = require('./automodService');

// ── In-memory user state ───────────────────────────────────────
// userData: Map<`${guildId}:${userId}`, UserState>
// Stores the sliding window data and infraction count per user.
const userData = new Map();

// punishedThisCycle: Set<messageId>
// Ensures each individual message triggers at most one punishment.
// Entries are removed after 1 second (fast GC, messages are unique).
const punishedThisCycle = new Set();

// ── Settings cache ─────────────────────────────────────────────
// Caching settings avoids a DB read on every single message.
// The cache is keyed by guildId and expires every 5 minutes.
const settingsCache = new Map(); // Map<guildId, { data, cachedAt }>
const CACHE_TTL_MS  = 5 * 60 * 1000; // 5 minutes

async function getSettings(guildId) {
  const cached = settingsCache.get(guildId);
  if (cached && Date.now() - cached.cachedAt < CACHE_TTL_MS) {
    return cached.data;
  }
  const settings = await ProtectionSettings.forGuild(guildId);
  settingsCache.set(guildId, { data: settings, cachedAt: Date.now() });
  return settings;
}

// Expose cache invalidation so config commands can force a refresh.
function invalidateCache(guildId) {
  settingsCache.delete(guildId);
}

// ── Periodic cleanup ───────────────────────────────────────────
// Clear user data entries where all timestamps are old.
// Prevents the Map from growing indefinitely on large servers.
setInterval(() => {
  const now = Date.now();
  for (const [key, state] of userData.entries()) {
    const MAX_AGE = 300_000; // 5 minutes
    const hasRecentMessages     = state.messages.some(m => now - m.timestamp < MAX_AGE);
    const hasRecentAttachments  = state.attachments.some(t => now - t < MAX_AGE);
    const infractionStillActive = state.infractions > 0 && (now - state.infractionResetAt < 3_600_000);
    if (!hasRecentMessages && !hasRecentAttachments && !infractionStillActive) {
      userData.delete(key);
    }
  }
}, 120_000); // every 2 minutes

// ── Helper: get or create user state ──────────────────────────
function getUserState(guildId, userId) {
  const key = `${guildId}:${userId}`;
  if (!userData.has(key)) {
    userData.set(key, {
      messages:          [],  // [{ content, timestamp }]
      attachments:       [],  // [timestamp]
      infractions:       0,
      infractionResetAt: 0,
    });
  }
  return userData.get(key);
}

// ── Helper: count emoji in a string ───────────────────────────
// Matches both Unicode emoji (the \p{Emoji} property class)
// and Discord custom emoji format: <:name:id> or <a:name:id>.
function countEmoji(str) {
  const unicodeEmoji = (str.match(/\p{Emoji_Presentation}/gu) ?? []).length;
  const customEmoji  = (str.match(/<a?:\w+:\d+>/g) ?? []).length;
  return unicodeEmoji + customEmoji;
}

// ── Helper: count URLs in a string ────────────────────────────
function countLinks(str) {
  return (str.match(/https?:\/\/\S+/gi) ?? []).length;
}

// ── Helper: count Discord invite links ────────────────────────
// Matches discord.gg/..., discord.com/invite/..., etc.
function hasInviteLink(str) {
  return /(discord\.gg\/|discord(?:app)?\.com\/invite\/)\S+/i.test(str);
}

// ── Helper: longest single-character run ──────────────────────
// Detects "aaaaaaaaaaaaaaa" style spam.  Returns the max length
// of any single repeated character sequence in the string.
function longestCharRun(str) {
  let max = 1, cur = 1;
  for (let i = 1; i < str.length; i++) {
    cur = str[i] === str[i - 1] ? cur + 1 : 1;
    if (cur > max) max = cur;
  }
  return max;
}

// ── Helper: content similarity score ──────────────────────────
// A fast approximation of similarity using normalized content.
// Returns true if two messages are "similar enough" to be
// considered duplicates.  We normalize whitespace and case,
// then check if the shared prefix is > 80% of the longer string.
function isSimilar(a, b) {
  const normalize = s => s.toLowerCase().replace(/\s+/g, ' ').trim();
  const na = normalize(a), nb = normalize(b);
  if (na === nb) return true;

  // Shared prefix length as a proxy for similarity.
  let shared = 0;
  const minLen = Math.min(na.length, nb.length);
  while (shared < minLen && na[shared] === nb[shared]) shared++;

  return shared / Math.max(na.length, nb.length) > 0.8;
}

// ══════════════════════════════════════════════════════════════
//  MAIN HANDLER
// ══════════════════════════════════════════════════════════════

/**
 * Analyses a message for spam signals.  Called by messageCreate.js.
 *
 * @param  {Message} message  — The discord.js Message object
 * @param  {Client}  client   — The Discord client
 */
async function handleMessage(message, client) {
  // ── Early exits (non-moderable messages) ────────────────
  if (!message.guild)          return; // DMs
  if (message.author.bot)      return; // bots
  if (message.webhookId)       return; // webhooks
  if (!message.member)         return; // shouldn't happen in guilds, defensive

  try {
    const settings = await getSettings(message.guild.id);
    const config   = settings.antiSpam;
    if (!config?.enabled) return;

    const { guild, author, member, content = '' } = message;

    // ── Whitelist checks ───────────────────────────────────
    if (config.whitelist?.includes(author.id))                    return;
    if (config.exemptChannels?.includes(message.channel.id))      return;
    if (member.roles.cache.some(r => config.exemptRoles?.includes(r.id))) return;

    const now   = Date.now();
    const state = getUserState(guild.id, author.id);
    const t     = config.thresholds;

    // ── Infraction decay ───────────────────────────────────
    // If enough time has passed since the last infraction, reset
    // the counter.  This gives reformed users a fresh start.
    if (state.infractions > 0 && (now - state.infractionResetAt) > config.infractionDecayMs) {
      state.infractions       = 0;
      state.infractionResetAt = 0;
    }

    // ── Record this message in the sliding window ──────────
    state.messages.push({ content, timestamp: now });
    // Prune messages older than the widest window we care about.
    // Using 30s as a conservative upper bound for all message windows.
    state.messages = state.messages.filter(m => now - m.timestamp < 30_000);

    if (message.attachments.size > 0) {
      state.attachments.push(now);
      state.attachments = state.attachments.filter(t => now - t < 30_000);
    }

    // ── Run all spam detectors ─────────────────────────────
    // Each detector returns a reason string if spam is detected,
    // or null if the message is clean.  We collect the first
    // positive detection and short-circuit.

    let spamReason = null;

    // 1. Message rate check.
    if (!spamReason) {
      const recentMsgs = state.messages.filter(m => now - m.timestamp < t.messageRate.window);
      if (recentMsgs.length >= t.messageRate.count) {
        spamReason = `Message flooding (${recentMsgs.length} messages in ${t.messageRate.window / 1000}s)`;
      }
    }

    // 2. Duplicate messages.
    if (!spamReason && content.length > 0) {
      const window = state.messages.filter(m => now - m.timestamp < t.duplicates.window && m.content !== content);
      const duplicateCount = state.messages.filter(m =>
        now - m.timestamp < t.duplicates.window && isSimilar(m.content, content)
      ).length;
      if (duplicateCount >= t.duplicates.count) {
        spamReason = `Duplicate message spam (${duplicateCount} similar messages in ${t.duplicates.window / 1000}s)`;
      }
    }

    // 3. Mention spam — check individual message, not a window.
    if (!spamReason) {
      const mentionCount = message.mentions.users.size + message.mentions.roles.size
        + (message.mentions.everyone ? 1 : 0);
      if (mentionCount >= t.mentionsPerMsg) {
        spamReason = `Mention spam (${mentionCount} mentions in a single message)`;
      }
    }

    // 4. Emoji spam.
    if (!spamReason) {
      const emojiCount = countEmoji(content);
      if (emojiCount >= t.emojisPerMsg) {
        spamReason = `Emoji spam (${emojiCount} emoji in a single message)`;
      }
    }

    // 5. Link spam.
    if (!spamReason) {
      const linkCount = countLinks(content);
      if (linkCount >= t.linksPerMsg) {
        spamReason = `Link spam (${linkCount} URLs in a single message)`;
      }
    }

    // 6. Newline spam.
    if (!spamReason) {
      const newlineCount = (content.match(/\n/g) ?? []).length;
      if (newlineCount >= t.newlinesPerMsg) {
        spamReason = `Newline spam (${newlineCount} newlines — formatted wall of text)`;
      }
    }

    // 7. Character repeat spam.
    if (!spamReason && content.length >= t.charRepeat) {
      const run = longestCharRun(content);
      if (run >= t.charRepeat) {
        spamReason = `Character repeat spam (single character repeated ${run} times)`;
      }
    }

    // 8. Attachment spam.
    if (!spamReason) {
      const recentAttachments = state.attachments.filter(ts => now - ts < t.attachments.window);
      if (recentAttachments.length >= t.attachments.count) {
        spamReason = `Attachment spam (${recentAttachments.length} uploads in ${t.attachments.window / 1000}s)`;
      }
    }

    // 9. Discord invite links.
    if (!spamReason && t.inviteLinks && hasInviteLink(content)) {
      spamReason = 'Unsolicited Discord invite link';
    }

    // ── No spam detected ───────────────────────────────────
    if (!spamReason) return;

    // ── De-duplication guard ───────────────────────────────
    // Ensure we don't punish the same message twice even if this
    // handler is called concurrently (shouldn't happen in Node's
    // single-threaded model, but defensive coding doesn't hurt).
    if (punishedThisCycle.has(message.id)) return;
    punishedThisCycle.add(message.id);
    setTimeout(() => punishedThisCycle.delete(message.id), 1000);

    // ── Increment infraction counter ───────────────────────
    state.infractions++;
    state.infractionResetAt = now;

    // ── Determine punishment from escalation ladder ────────
    // Walk through the sorted punishment steps and find the one
    // matching the current infraction count.  If the user has
    // more infractions than any step defines, use the last step
    // (the most severe) — this "caps" at the maximum severity.
    const steps = [...(config.punishments ?? [])].sort((a, b) => b.infractions - a.infractions);
    const step  = steps.find(s => state.infractions >= s.infractions) ?? steps[steps.length - 1];

    if (!step) return; // no punishment steps configured

    // ── Delete the offending message ───────────────────────
    const msgToDelete = config.deleteMessages ? message : null;

    // ── Apply punishment ───────────────────────────────────
    await automodService.punish({
      client,
      guild,
      target:       member,
      punishment:   step.type,
      reason:       spamReason,
      duration:     step.duration ?? null,
      system:       'ANTISPAM',
      logChannelId: config.logChannelId,
      deleteMsg:    msgToDelete,
      extraFields: [
        { name: 'Channel',    value: `<#${message.channel.id}>`, inline: true },
        { name: 'Infraction', value: `#${state.infractions}`,    inline: true },
      ],
    });

  } catch (err) {
    console.error('[AntiSpam] Error processing message:', err.message);
  }
}

module.exports = { handleMessage, invalidateCache };