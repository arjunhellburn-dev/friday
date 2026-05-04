// ─────────────────────────────────────────────────────────────
//  src/services/moderationService.js  —  Core Business Logic
//
//  This is the most important file in the codebase.  It is the
//  "brain" that sits between slash commands and the Discord API.
//
//  WHY a service layer?
//  Commands handle user input and UI.  The Discord API handles
//  network calls.  The service layer owns everything in between:
//    • Generating case IDs
//    • Persisting infractions to the database
//    • Calling the Discord API (ban, kick, timeout…)
//    • Sending mod-log embeds
//    • DM'ing the target user
//
//  Separating this from commands means:
//    1. Commands stay thin and readable.
//    2. The same logic path is reachable from auto-mod later
//       without duplicating code.
//    3. You can unit test moderation logic without mocking
//       command interactions.
//
//  Each exported function follows the same contract:
//    Input:  a plain options object
//    Output: { success: boolean, infraction?, error? }
//  The caller (command) decides how to present the outcome;
//  this layer never touches interaction.reply().
// ─────────────────────────────────────────────────────────────

const { PermissionFlagsBits } = require('discord.js');
const Infraction    = require('../models/Infraction');
const GuildSettings = require('../models/GuildSettings');
const { logEmbed, dmEmbed }   = require('../utils/embedBuilder');

// ── Internal helpers ──────────────────────────────────────────

/**
 * Attempts to DM the target user before the punishment is
 * executed (it must be before a ban, because after the ban we
 * can no longer DM them as they have left the guild).
 * Failure is silently swallowed — a failed DM should never
 * prevent a ban from going through.
 */
async function tryDmUser(target, guild, type, reason, duration) {
  const settings = await GuildSettings.forGuild(guild.id);
  const shouldNotify = settings.notifyOnPunish ??
    (process.env.NOTIFY_USERS_ON_PUNISH !== 'false');

  if (!shouldNotify) return;

  try {
    const embed = dmEmbed({ type, guild, reason, duration });
    await target.send({ embeds: [embed] });
  } catch {
    // User has DMs disabled or has blocked the bot — carry on.
  }
}

/**
 * Posts a structured mod-log embed to the configured log channel.
 * If no channel is configured or the send fails (bot lacks perms),
 * we log to console but do NOT throw — logging failure should
 * never abort a successfully executed moderation action.
 */
async function postModLog({ guild, client, type, target, moderator, reason, duration, caseId }) {
  try {
    const settings = await GuildSettings.forGuild(guild.id);
    const channelId = settings.modLogChannelId ?? process.env.MOD_LOG_CHANNEL_ID;
    if (!channelId) return;

    const channel = await guild.channels.fetch(channelId).catch(() => null);
    if (!channel?.isTextBased()) return;

    const embed = logEmbed({ type, target, moderator, reason, duration, caseId, guild });
    await channel.send({ embeds: [embed] });
  } catch (err) {
    console.error('[ModLog] Failed to post log embed:', err.message);
  }
}

/**
 * Creates and saves an Infraction document to MongoDB.
 * Returns the saved document (caller may need the caseId).
 */
async function createInfraction({ guildId, type, target, moderator, reason, duration }) {
  const caseId = await Infraction.nextCaseId(guildId);
  const expiresAt = duration ? new Date(Date.now() + duration) : null;

  const infraction = await Infraction.create({
    caseId,
    guildId,
    targetId:     target.id,
    targetTag:    target.tag  ?? target.user?.tag ?? 'Unknown#0000',
    moderatorId:  moderator.id,
    moderatorTag: moderator.tag,
    type,
    reason,
    duration:  duration ?? null,
    expiresAt,
    active:    true,
  });

  return infraction;
}

// ════════════════════════════════════════════════════════════════
//  PUBLIC MODERATION FUNCTIONS
// ════════════════════════════════════════════════════════════════

/**
 * Bans a user from a guild.
 *
 * @param {Object} opts
 *   guild      — Guild object
 *   target     — GuildMember | User (User if not in guild)
 *   moderator  — User object of the moderator
 *   reason     — string
 *   duration   — ms (null = permanent)
 *   deleteMessages — days of messages to purge (0–7)
 *   client     — Discord Client (for log posting)
 */
async function ban({ guild, target, moderator, reason, duration, deleteMessages = 0, client }) {
  try {
    // DM before the ban so we can still reach them in the guild.
    const member = guild.members.cache.get(target.id);
    if (member) await tryDmUser(member, guild, duration ? 'TEMPBAN' : 'BAN', reason, duration);

    await guild.bans.create(target.id, {
      reason:               `[Case by ${moderator.tag}] ${reason}`,
      deleteMessageSeconds: Math.min(Math.max(deleteMessages, 0), 7) * 24 * 60 * 60,
    });

    const infraction = await createInfraction({
      guildId: guild.id,
      type:    duration ? 'TEMPBAN' : 'BAN',
      target,
      moderator,
      reason,
      duration,
    });

    await postModLog({ guild, client, type: infraction.type, target, moderator, reason, duration, caseId: infraction.caseId });

    return { success: true, infraction };
  } catch (error) {
    console.error('[BanService]', error);
    return { success: false, error: error.message };
  }
}

/**
 * Unbans a user from a guild by their user ID.
 */
async function unban({ guild, targetId, moderator, reason, client }) {
  try {
    // Fetch the ban entry to get the User object (for display).
    const ban = await guild.bans.fetch(targetId).catch(() => null);
    if (!ban) return { success: false, error: 'This user is not currently banned.' };

    await guild.bans.remove(targetId, `[Case by ${moderator.tag}] ${reason}`);

    // Mark any active BAN/TEMPBAN infractions for this user as inactive.
    await Infraction.updateMany(
      { guildId: guild.id, targetId, type: { $in: ['BAN', 'TEMPBAN'] }, active: true },
      { active: false }
    );

    const infraction = await createInfraction({
      guildId: guild.id, type: 'UNBAN', target: ban.user, moderator, reason, duration: null,
    });

    await postModLog({ guild, client, type: 'UNBAN', target: ban.user, moderator, reason, duration: null, caseId: infraction.caseId });

    return { success: true, infraction, target: ban.user };
  } catch (error) {
    console.error('[UnbanService]', error);
    return { success: false, error: error.message };
  }
}

/**
 * Kicks a member from the guild.
 */
async function kick({ guild, target, moderator, reason, client }) {
  try {
    const member = guild.members.cache.get(target.id)
      ?? await guild.members.fetch(target.id).catch(() => null);
    if (!member) return { success: false, error: 'Member not found in this server.' };

    await tryDmUser(member, guild, 'KICK', reason, null);
    await member.kick(`[Case by ${moderator.tag}] ${reason}`);

    const infraction = await createInfraction({
      guildId: guild.id, type: 'KICK', target: target, moderator, reason, duration: null,
    });

    await postModLog({ guild, client, type: 'KICK', target, moderator, reason, duration: null, caseId: infraction.caseId });

    return { success: true, infraction };
  } catch (error) {
    console.error('[KickService]', error);
    return { success: false, error: error.message };
  }
}

/**
 * Times out (mutes) a member using Discord's native timeout API.
 * Duration is capped at 28 days per Discord's API limit.
 *
 * @param {number} duration — ms; required for mute
 */
async function mute({ guild, target, moderator, reason, duration, client }) {
  try {
    const member = guild.members.cache.get(target.id)
      ?? await guild.members.fetch(target.id).catch(() => null);
    if (!member) return { success: false, error: 'Member not found in this server.' };

    // Discord's timeout API cap: 28 days.
    const MAX_TIMEOUT_MS = 28 * 24 * 60 * 60 * 1000;
    const clampedDuration = Math.min(duration, MAX_TIMEOUT_MS);

    await tryDmUser(member, guild, 'MUTE', reason, clampedDuration);
    await member.timeout(clampedDuration, `[Case by ${moderator.tag}] ${reason}`);

    const infraction = await createInfraction({
      guildId: guild.id, type: 'MUTE', target, moderator, reason, duration: clampedDuration,
    });

    await postModLog({ guild, client, type: 'MUTE', target, moderator, reason, duration: clampedDuration, caseId: infraction.caseId });

    return { success: true, infraction };
  } catch (error) {
    console.error('[MuteService]', error);
    return { success: false, error: error.message };
  }
}

/**
 * Removes a timeout from a member.
 */
async function unmute({ guild, target, moderator, reason, client }) {
  try {
    const member = guild.members.cache.get(target.id)
      ?? await guild.members.fetch(target.id).catch(() => null);
    if (!member) return { success: false, error: 'Member not found in this server.' };

    if (!member.isCommunicationDisabled()) {
      return { success: false, error: 'This member is not currently muted.' };
    }

    await member.timeout(null, `[Case by ${moderator.tag}] ${reason}`);

    await Infraction.updateMany(
      { guildId: guild.id, targetId: target.id, type: 'MUTE', active: true },
      { active: false }
    );

    const infraction = await createInfraction({
      guildId: guild.id, type: 'UNMUTE', target, moderator, reason, duration: null,
    });

    await postModLog({ guild, client, type: 'UNMUTE', target, moderator, reason, duration: null, caseId: infraction.caseId });

    return { success: true, infraction };
  } catch (error) {
    console.error('[UnmuteService]', error);
    return { success: false, error: error.message };
  }
}

/**
 * Issues a formal warning to a user (no Discord-side action,
 * only a database record + log embed + DM).
 */
async function warn({ guild, target, moderator, reason, client }) {
  try {
    const member = guild.members.cache.get(target.id);
    if (member) await tryDmUser(member, guild, 'WARN', reason, null);

    const infraction = await createInfraction({
      guildId: guild.id, type: 'WARN', target, moderator, reason, duration: null,
    });

    await postModLog({ guild, client, type: 'WARN', target, moderator, reason, duration: null, caseId: infraction.caseId });

    return { success: true, infraction };
  } catch (error) {
    console.error('[WarnService]', error);
    return { success: false, error: error.message };
  }
}

/**
 * Fetches all infractions for a user in a guild, most recent first.
 */
async function getInfractions({ guildId, targetId }) {
  return Infraction.find({ guildId, targetId }).sort({ caseId: -1 }).lean();
}

module.exports = { ban, unban, kick, mute, unmute, warn, getInfractions };