// ─────────────────────────────────────────────────────────────
//  src/services/antiNukeService.js  —  Server Structure Protection
//
//  A "nuke" is when someone with elevated privileges — a rogue
//  admin, a compromised account, or a malicious bot — rapidly
//  performs destructive operations: deleting channels, deleting
//  roles, mass-banning members, creating spam webhooks, or
//  granting dangerous permissions to arbitrary roles.
//
//  HOW DETECTION WORKS — THE SLIDING WINDOW:
//  ──────────────────────────────────────────
//  For each (guild, user, actionType) combination, we maintain
//  an array of timestamps of recent actions.  On every new action:
//    1.  Record the current timestamp.
//    2.  Prune any timestamps older than the threshold window.
//    3.  If the remaining count >= the threshold count: trigger.
//
//  This is called a "sliding window" because the active window
//  always ends at "right now" and slides forward with time,
//  naturally expiring old events without any background job.
//
//  EXAMPLE:
//    Threshold: 3 channel deletes in 10 seconds.
//    At T=0s: delete channel A → [0]            → 1 event, ok.
//    At T=3s: delete channel B → [0, 3]          → 2 events, ok.
//    At T=7s: delete channel C → [0, 3, 7]       → 3 events, TRIGGER.
//    Punishment fires.  The window clears for this user.
//
//  At T=12s: delete channel D → [3, 7, 12]       → 3 events again.
//    But this user was just punished at T=7, and our punished-set
//    prevents double-punishment for a cooldown period.
//
//  IN-MEMORY VS DATABASE:
//  ─────────────────────
//  We use a plain Map for the sliding window, not MongoDB.
//  Anti-nuke detection must be FAST — the time between detecting
//  and acting on a nuke can determine how much damage is done.
//  A database round-trip (even 20ms) is too slow.  The Map is
//  synchronous, in-process, and effectively instant.
//
//  The tradeoff: if the bot restarts mid-nuke, the counters reset.
//  We accept this — a restart is itself a disruption that would
//  likely end a nuke attempt anyway.
// ─────────────────────────────────────────────────────────────

const { AuditLogEvent, PermissionFlagsBits } = require('discord.js');
const ProtectionSettings = require('../models/ProtectionSettings');
const automodService     = require('./automodService');
const { DANGEROUS_PERMISSIONS } = automodService;

// ── In-memory state ───────────────────────────────────────────

// actionWindows: Map<`${guildId}:${userId}:${actionType}`, number[]>
//   Stores arrays of timestamps (ms) for each user+action combination.
const actionWindows = new Map();

// recentlyPunished: Map<`${guildId}:${userId}`, number>
//   Stores the timestamp when a user was last punished by anti-nuke.
//   Used as a cooldown to avoid repeatedly punishing the same attacker
//   across multiple triggered thresholds simultaneously.
const recentlyPunished = new Map();

// PUNISHMENT_COOLDOWN_MS: Minimum time between auto-nuke punishments
// for the same user.  Without this, a single mass-delete could trigger
// every threshold simultaneously and fire 5 bans at once.
const PUNISHMENT_COOLDOWN_MS = 10_000; // 10 seconds

// Periodically remove stale sliding window data to prevent unbounded
// Map growth.  We run this every 60 seconds.
setInterval(() => {
  const now = Date.now();
  for (const [key, timestamps] of actionWindows.entries()) {
    // Extract the window duration from the key isn't easy at cleanup time,
    // so we use a generous 2-minute cutoff — any window shorter than 2min
    // will have all its relevant events naturally expire by then.
    const filtered = timestamps.filter(t => now - t < 120_000);
    if (filtered.length === 0) {
      actionWindows.delete(key);
    } else {
      actionWindows.set(key, filtered);
    }
  }
  // Clean up old punishment cooldowns.
  for (const [key, timestamp] of recentlyPunished.entries()) {
    if (now - timestamp > PUNISHMENT_COOLDOWN_MS) recentlyPunished.delete(key);
  }
}, 60_000);

// ── Core sliding window functions ─────────────────────────────

/**
 * Records one instance of an action and returns how many
 * instances have occurred within the configured window.
 *
 * @param  {string} guildId
 * @param  {string} userId
 * @param  {string} actionType  — e.g. 'channelDelete', 'ban'
 * @param  {number} windowMs    — The sliding window in ms
 * @returns {number}            — Count of actions in the window
 */
function recordAction(guildId, userId, actionType, windowMs) {
  const key = `${guildId}:${userId}:${actionType}`;
  const now  = Date.now();

  const existing = actionWindows.get(key) ?? [];
  // Keep only timestamps within the active window.
  const active = existing.filter(t => now - t < windowMs);
  active.push(now);
  actionWindows.set(key, active);

  return active.length;
}

/**
 * Clears the action window for a user after they've been punished.
 * Prevents cascade-triggering from the same burst of events.
 */
function clearWindows(guildId, userId) {
  for (const key of actionWindows.keys()) {
    if (key.startsWith(`${guildId}:${userId}:`)) {
      actionWindows.delete(key);
    }
  }
}

// ── The main event handler ─────────────────────────────────────

/**
 * Called by the guildAuditLogEntryCreate event for every audit log
 * entry.  We inspect the entry's action type and route to the
 * appropriate threshold check.
 *
 * @param {GuildAuditLogsEntry} entry  — The audit log entry
 * @param {Guild}               guild  — The guild
 * @param {Client}              client — The Discord client
 */
async function handleAuditLogEntry(entry, guild, client) {
  try {
    // Load this guild's protection settings from DB.
    // We lean() (return plain JS object) for speed since we're
    // only reading, never mutating the Mongoose document here.
    const settings = await ProtectionSettings.forGuild(guild.id);
    const config   = settings.antiNuke;

    if (!config?.enabled) return;

    // Executor is the user who performed the audited action.
    // It can be null if Discord couldn't attribute the action.
    const executor = entry.executor;
    if (!executor) return;

    // Never punish the bot itself (would cause an infinite loop).
    if (executor.id === client.user.id) return;

    // Whitelisted users bypass all anti-nuke checks.
    // The guild owner is implicitly trusted.
    if (config.whitelist?.includes(executor.id)) return;
    if (executor.id === guild.ownerId)            return;

    // Route to the appropriate checker based on audit log action type.
    await routeEntry(entry, guild, executor, config, client);

  } catch (err) {
    console.error('[AntiNuke] Error handling audit log entry:', err.message);
  }
}

/**
 * Maps audit log action types to our threshold checks.
 * Each case extracts relevant context and calls checkThreshold().
 */
async function routeEntry(entry, guild, executor, config, client) {
  const { action } = entry;

  switch (action) {
    // ── Channel operations ─────────────────────────────────
    case AuditLogEvent.ChannelDelete: {
      const count = recordAction(guild.id, executor.id, 'channelDelete', config.thresholds.channelDelete.window);
      await checkThreshold({
        count, threshold: config.thresholds.channelDelete,
        guild, executor, config, client,
        reason: `Mass channel deletion detected (${count} channels deleted in ${config.thresholds.channelDelete.window / 1000}s)`,
        system: 'ANTINUKE',
        extraFields: [{ name: 'Deleted Channel', value: entry.target?.name ?? 'Unknown', inline: true }],
      });
      break;
    }

    case AuditLogEvent.ChannelCreate: {
      const count = recordAction(guild.id, executor.id, 'channelCreate', config.thresholds.channelCreate.window);
      await checkThreshold({
        count, threshold: config.thresholds.channelCreate,
        guild, executor, config, client,
        reason: `Mass channel creation detected (${count} channels created in ${config.thresholds.channelCreate.window / 1000}s)`,
        system: 'ANTINUKE',
      });
      break;
    }

    // ── Role operations ────────────────────────────────────
    case AuditLogEvent.RoleDelete: {
      const count = recordAction(guild.id, executor.id, 'roleDelete', config.thresholds.roleDelete.window);
      await checkThreshold({
        count, threshold: config.thresholds.roleDelete,
        guild, executor, config, client,
        reason: `Mass role deletion detected (${count} roles deleted in ${config.thresholds.roleDelete.window / 1000}s)`,
        system: 'ANTINUKE',
        extraFields: [{ name: 'Deleted Role', value: entry.target?.name ?? 'Unknown', inline: true }],
      });
      break;
    }

    case AuditLogEvent.RoleCreate: {
      const count = recordAction(guild.id, executor.id, 'roleCreate', config.thresholds.roleCreate.window);
      await checkThreshold({
        count, threshold: config.thresholds.roleCreate,
        guild, executor, config, client,
        reason: `Mass role creation detected (${count} roles created in ${config.thresholds.roleCreate.window / 1000}s)`,
        system: 'ANTINUKE',
      });
      break;
    }

    // ── Role permission escalation ─────────────────────────
    // This is the sneaky nuke vector: giving a low role Administrator
    // permissions and then using that role to wreak havoc.
    case AuditLogEvent.RoleUpdate: {
      const changes     = entry.changes ?? [];
      const permChange  = changes.find(c => c.key === 'permissions');
      if (!permChange) break;

      const newPerms = BigInt(permChange.new ?? 0);
      const oldPerms = BigInt(permChange.old ?? 0);

      // Check if any dangerous permission was newly granted.
      const newlyGranted = DANGEROUS_PERMISSIONS.filter(perm => {
        return (newPerms & perm) === perm && (oldPerms & perm) !== perm;
      });

      if (newlyGranted.length === 0) break;

      const count = recordAction(guild.id, executor.id, 'dangerousPermission', config.thresholds.dangerousPermission.window);
      await checkThreshold({
        count, threshold: config.thresholds.dangerousPermission,
        guild, executor, config, client,
        reason: `Dangerous permission granted to role "${entry.target?.name ?? 'Unknown'}" — possible privilege escalation attack`,
        system: 'ANTINUKE',
        extraFields: [{ name: 'Granted Permissions', value: newlyGranted.length + ' dangerous permission(s)', inline: true }],
      });
      break;
    }

    // ── Member punishments ─────────────────────────────────
    case AuditLogEvent.MemberBanAdd: {
      const count = recordAction(guild.id, executor.id, 'ban', config.thresholds.ban.window);
      await checkThreshold({
        count, threshold: config.thresholds.ban,
        guild, executor, config, client,
        reason: `Mass ban detected (${count} bans in ${config.thresholds.ban.window / 1000}s)`,
        system: 'ANTINUKE',
      });
      break;
    }

    case AuditLogEvent.MemberKick: {
      const count = recordAction(guild.id, executor.id, 'kick', config.thresholds.kick.window);
      await checkThreshold({
        count, threshold: config.thresholds.kick,
        guild, executor, config, client,
        reason: `Mass kick detected (${count} kicks in ${config.thresholds.kick.window / 1000}s)`,
        system: 'ANTINUKE',
      });
      break;
    }

    // ── Webhook creation ───────────────────────────────────
    // Webhooks are used in spam attacks to pump messages into
    // channels without needing a user account.  Multiple webhook
    // creations in quick succession is a common attack vector.
    case AuditLogEvent.WebhookCreate: {
      const count = recordAction(guild.id, executor.id, 'webhookCreate', config.thresholds.webhookCreate.window);
      await checkThreshold({
        count, threshold: config.thresholds.webhookCreate,
        guild, executor, config, client,
        reason: `Mass webhook creation detected (${count} webhooks in ${config.thresholds.webhookCreate.window / 1000}s)`,
        system: 'ANTINUKE',
      });
      break;
    }

    // ── Bot additions ──────────────────────────────────────
    // Adding a malicious bot is one of the most dangerous attack
    // vectors — a compromised admin can add a bot with full
    // permissions that then immediately nukes the server.
    case AuditLogEvent.BotAdd: {
      const count = recordAction(guild.id, executor.id, 'botAdd', config.thresholds.botAdd.window);
      await checkThreshold({
        count, threshold: config.thresholds.botAdd,
        guild, executor, config, client,
        reason: `Suspicious mass bot addition (${count} bots added in ${config.thresholds.botAdd.window / 1000}s)`,
        system: 'ANTINUKE',
        extraFields: [{ name: 'Added Bot', value: `<@${entry.target?.id ?? 'Unknown'}>`, inline: true }],
      });
      break;
    }
  }
}

// ── Threshold checker ─────────────────────────────────────────
/**
 * Compares a recorded count against the configured threshold.
 * If it's met or exceeded, applies the punishment and clears
 * the window to prevent repeated triggers.
 */
async function checkThreshold({ count, threshold, guild, executor, config, client, reason, system, extraFields = [] }) {
  if (count < threshold.count) return; // not yet at threshold

  // Check punishment cooldown.
  const cooldownKey = `${guild.id}:${executor.id}`;
  const lastPunished = recentlyPunished.get(cooldownKey) ?? 0;
  if (Date.now() - lastPunished < PUNISHMENT_COOLDOWN_MS) return;

  // Record punishment time and clear action windows BEFORE the
  // async punishment call to prevent race conditions on slow networks.
  recentlyPunished.set(cooldownKey, Date.now());
  clearWindows(guild.id, executor.id);

  console.warn(`[AntiNuke] Triggering on ${executor.tag} in ${guild.name}: ${reason}`);

  // Fetch the executor as a GuildMember (we need the member object
  // to strip roles, check kickability, etc.)
  const executorMember = await guild.members.fetch(executor.id).catch(() => null);
  if (!executorMember) return; // user left before we could act

  await automodService.punish({
    client,
    guild,
    target:       executorMember,
    punishment:   config.punishment ?? 'ban',
    reason,
    duration:     null,
    system,
    logChannelId: config.logChannelId,
    extraFields,
  });
}

module.exports = { handleAuditLogEntry };