// ─────────────────────────────────────────────────────────────
//  src/utils/permissions.js  —  Permission & Hierarchy Guards
//
//  Security is the most critical part of a moderation bot.  If
//  permission checks are scattered across commands they are easy
//  to forget or implement inconsistently.  Centralising every
//  check here means:
//    • There is exactly one place to audit.
//    • Adding a new command requires only one import.
//    • Fixes propagate to all commands simultaneously.
//
//  The hierarchy model mirrors Discord's own rule:
//    "A role can only manage roles below it in the hierarchy."
//  We enforce the same rule for users:
//    A moderator can only act on members whose HIGHEST role is
//    BELOW the moderator's HIGHEST role.
// ─────────────────────────────────────────────────────────────

const { PermissionFlagsBits } = require('discord.js');
const GuildSettings = require('../models/GuildSettings');
const config = require('../config');

/**
 * Checks whether a GuildMember is authorised to perform
 * moderation actions.
 *
 * A member is authorised when ANY of these is true:
 *   1. They have the ADMINISTRATOR permission (guild owners,
 *      head admins — they bypass everything).
 *   2. They have MANAGE_GUILD (server managers).
 *   3. Their highest role position meets the guild's configured
 *      minimum modRolePosition.
 *
 * @param  {GuildMember} member        — The actor/moderator
 * @param  {Object}      [settings]    — Pre-fetched GuildSettings (optional; saves a DB call)
 * @returns {Promise<{ allowed: boolean, reason?: string }>}
 */
async function isModerator(member, settings = null) {
  // Administrators can always moderate — short-circuit early.
  if (member.permissions.has(PermissionFlagsBits.Administrator)) {
    return { allowed: true };
  }

  // MANAGE_GUILD is a strong proxy for "server staff" on most servers.
  if (member.permissions.has(PermissionFlagsBits.ManageGuild)) {
    return { allowed: true };
  }

  // Fall through to role-position check using guild settings.
  const gs = settings ?? await GuildSettings.forGuild(member.guild.id);
  const requiredPosition = gs.modRolePosition ?? 1;

  if (member.roles.highest.position >= requiredPosition) {
    return { allowed: true };
  }

  return {
    allowed: false,
    reason:  `You need a role at position **${requiredPosition}** or higher to use moderation commands.`,
  };
}

/**
 * Checks whether a moderator can act on a target.
 *
 * This enforces Discord's role hierarchy — you cannot punish
 * someone whose roles are equal to or higher than yours.
 * We also prevent the bot from punishing itself or the guild owner.
 *
 * @param  {GuildMember} moderator  — The person executing the command
 * @param  {GuildMember} target     — The person being punished
 * @param  {Client}      client     — The Discord client (to get bot's own member)
 * @returns {{ allowed: boolean, reason?: string }}
 */
function canActOn(moderator, target, client) {
  // Nobody can punish themselves.
  if (moderator.id === target.id) {
    return { allowed: false, reason: 'You cannot perform moderation actions on yourself.' };
  }

  // The bot cannot punish itself.
  if (target.id === client.user.id) {
    return { allowed: false, reason: 'I cannot moderate myself.' };
  }

  // The guild owner is untouchable — Discord won't execute the
  // API call anyway, but we surface a friendly message.
  if (target.id === target.guild.ownerId) {
    return { allowed: false, reason: 'You cannot moderate the server owner.' };
  }

  // Role hierarchy check.
  // GuildMember#roles.highest gives the Role object with the
  // highest position integer.  Position 0 = @everyone.
  if (target.roles.highest.position >= moderator.roles.highest.position) {
    return {
      allowed: false,
      reason:  `You cannot moderate **${target.user.tag}** because their highest role is equal to or above yours.`,
    };
  }

  // Check that the bot itself can act on the target.
  // Even if the human moderator has permission, the bot may not.
  const botMember = moderator.guild.members.me;
  if (botMember && target.roles.highest.position >= botMember.roles.highest.position) {
    return {
      allowed: false,
      reason:  `I cannot moderate **${target.user.tag}** because their highest role is equal to or above mine. Please adjust my role position.`,
    };
  }

  return { allowed: true };
}

/**
 * Checks that the bot itself has a specific permission in the
 * current guild.  Used before API calls that require bot-side
 * permissions (e.g. BAN_MEMBERS, MUTE_MEMBERS).
 *
 * @param  {Guild}             guild       — The guild context
 * @param  {bigint}            permission  — A PermissionFlagsBits constant
 * @returns {{ allowed: boolean, reason?: string }}
 */
function botHasPermission(guild, permission) {
  const botMember = guild.members.me;
  if (!botMember) {
    return { allowed: false, reason: 'Unable to resolve my own member object. Please re-invite the bot.' };
  }
  if (!botMember.permissions.has(permission)) {
    const permName = Object.entries(PermissionFlagsBits)
      .find(([, v]) => v === permission)?.[0] ?? 'UNKNOWN';
    return {
      allowed: false,
      reason:  `I am missing the **${permName}** permission required to perform this action.`,
    };
  }
  return { allowed: true };
}

/**
 * Checks whether a Discord user is a registered bot developer / owner.
 *
 * Checks:
 *   1. `process.env.DEVELOPER_IDS` (comma-separated Discord user IDs)
 *   2. `client.application.owner` (single User or Team members)
 *
 * @param  {User}   user
 * @param  {Client} client
 * @returns {Promise<boolean>}
 */
async function isDeveloper(user, client) {
  if (!user) return false;

  const envIds = (process.env.DEVELOPER_IDS || process.env.DEV_USER_IDS || '')
    .split(',')
    .map(id => id.trim())
    .filter(Boolean);

  if (config.devUserIds?.includes(user.id) || envIds.includes(user.id)) return true;

  if (client?.application) {
    if (!client.application.owner) {
      await client.application.fetch().catch(() => {});
    }
    const owner = client.application.owner;
    if (owner) {
      if (owner.id === user.id) return true;
      if (owner.members?.has(user.id)) return true;
    }
  }

  return false;
}

module.exports = { isModerator, canActOn, botHasPermission, isDeveloper };