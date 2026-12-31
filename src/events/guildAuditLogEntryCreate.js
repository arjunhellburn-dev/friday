// ─────────────────────────────────────────────────────────────
//  src/events/guildAuditLogEntryCreate.js  —  Audit Log Watcher
//
//  Discord's audit log records who did what in a server — which
//  is exactly the information anti-nuke needs to answer the
//  question: "Who just deleted this channel?"
//
//  The guildAuditLogEntryCreate event (added in discord.js v14.3)
//  fires in near-real-time whenever a new audit log entry is
//  created.  This is significantly better than the old approach
//  of polling guild.fetchAuditLogs() after a channel/role delete
//  event, because:
//    • No polling latency — we're notified immediately.
//    • No race conditions — the executor is already in the entry.
//    • No extra API requests — Discord pushes this to us via
//      the gateway (WebSocket), not HTTP.
//
//  INTENT REQUIREMENT:
//  This event requires GatewayIntentBits.GuildModeration, which
//  is already declared in src/index.js.  It also requires the
//  GUILD_MODERATION privileged intent to be enabled in the
//  Discord Developer Portal under Bot → Privileged Gateway Intents.
//
//  EVENT PARAMETERS:
//  Unlike most Discord events, guildAuditLogEntryCreate fires
//  with (auditLogEntry, guild) — the guild is the second argument
//  rather than being derived from the entry.
// ─────────────────────────────────────────────────────────────

const { handleAuditLogEntry } = require('../services/antiNukeService');
const { logGuildAuditEntry } = require('../services/auditLogService');

module.exports = {
  name:  'guildAuditLogEntryCreate',
  once:  false,

  // discord.js passes (entry, guild) for this event.
  // Our event handler passes (...args, client), so:
  //   args[0] = entry, args[1] = guild, args[2] = client
  async execute(entry, guild, client) {
    await handleAuditLogEntry(entry, guild, client);
    await logGuildAuditEntry(entry, guild).catch(() => {});
  },
};