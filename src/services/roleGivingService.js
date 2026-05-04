// ─────────────────────────────────────────────────────────────
//  src/services/roleGivingService.js  —  Role Assignment Engine
//
//  This service owns every decision about role giving and
//  removal.  The five slash commands (/staff, /friend, /vip,
//  /guest, /girl) are intentionally "dumb" — they parse user
//  input and then immediately hand control here.  This means:
//
//    • All guard logic (not configured, bot rank too low,
//      target is bot) lives in one auditable place.
//    • Adding a sixth role category in the future only requires
//      touching the model and this file — never the commands.
//    • The toggle behaviour (add if missing, remove if present)
//      is implemented exactly once and is therefore consistent
//      across all five categories.
//
//  TOGGLE MECHANIC IN DETAIL
//  ─────────────────────────
//  GuildMember#roles.cache is a Collection<Snowflake, Role> that
//  discord.js keeps synchronised with the gateway.  We call
//  .has(roleId) to check presence — this is an in-memory Map
//  lookup (O(1), no API call).  Based on the result we either
//  call member.roles.add() or member.roles.remove(), each of
//  which performs exactly one PATCH /guilds/:id/members/:id/roles
//  request.  We return an 'action' field so the command can
//  phrase its confirmation embed correctly ("given" vs "removed").
//
//  LOGGING
//  ───────
//  When logActions is enabled in guild settings, we post a
//  compact embed to the mod-log channel.  This gives server
//  admins a full audit trail of every role assignment —
//  especially valuable for the Staff category where mis-
//  assigned permissions could be a security concern.
// ─────────────────────────────────────────────────────────────

const { EmbedBuilder } = require('discord.js');
const GuildSettings    = require('../models/GuildSettings');
const { COLORS }       = require('../utils/embedBuilder');

// ── Category metadata ──────────────────────────────────────────
//
// A central lookup table that maps category keys (as stored in
// the DB and used internally) to display-ready labels and
// colour accents.  Adding a new category is a one-line addition
// to this object — nothing else needs to change.
const CATEGORY_META = {
  staff:  { label: 'Staff',  emoji: '🛡️', color: 0x5865F2 },  // Blurple
  friend: { label: 'Friend', emoji: '🤝', color: 0x57F287 },  // Green
  vip:    { label: 'VIP',    emoji: '⭐', color: 0xFEE75C },  // Gold
  guest:  { label: 'Guest',  emoji: '👋', color: 0xEB459E },  // Pink
  girl:   { label: 'Girl',   emoji: '💜', color: 0xE91E63 },  // Deep pink
};

/**
 * The DB field name for a given category.
 * e.g. 'staff' → 'staffRoleId'
 *
 * @param  {string} category
 * @returns {string}
 */
function roleIdField(category) {
  return `${category}RoleId`;
}

/**
 * Core toggle function.  Call this from every role command.
 *
 * @param {Object} opts
 *   guild      — Discord Guild
 *   target     — GuildMember to give/remove the role from
 *   moderator  — GuildMember who ran the command (for the log)
 *   category   — 'staff' | 'friend' | 'vip' | 'guest' | 'girl'
 *   client     — Discord Client (for log posting)
 *
 * @returns {Promise<{
 *   success:  boolean,
 *   action:   'given' | 'removed' | null,
 *   role:     Role | null,
 *   error:    string | null
 * }>}
 */
async function toggleRole({ guild, target, moderator, category, client }) {

  // ── 1. Load guild settings ──────────────────────────────
  const settings = await GuildSettings.forGuild(guild.id);
  const rg       = settings.roleGiving ?? {};

  // ── 2. Look up the configured role ID ──────────────────
  const field  = roleIdField(category);
  const roleId = rg[field];

  if (!roleId) {
    // The admin has not yet run /roleconfig to map this category.
    // Return a structured error the command can surface cleanly.
    return {
      success: false,
      action:  null,
      role:    null,
      error:   `The **${CATEGORY_META[category]?.label ?? category}** role has not been configured yet.\nAn Administrator must run \`/roleconfig set ${category} @role\` first.`,
    };
  }

  // ── 3. Resolve the Role object ──────────────────────────
  //
  // guild.roles.cache is populated from the gateway, so this
  // is an in-memory lookup — no HTTP request needed.
  // We fall back to a fetch() if for some reason it's not cached.
  let role = guild.roles.cache.get(roleId);
  if (!role) {
    role = await guild.roles.fetch(roleId).catch(() => null);
  }

  if (!role) {
    return {
      success: false,
      action:  null,
      role:    null,
      error:   `The configured role (ID \`${roleId}\`) no longer exists. Please re-run \`/roleconfig set ${category} @role\`.`,
    };
  }

  // ── 4. Bot hierarchy check ──────────────────────────────
  //
  // Discord will refuse to assign a role that sits AT or ABOVE
  // the bot's highest role.  We detect this here and surface a
  // friendly message rather than letting the API return a 403.
  const botMember = guild.members.me;
  if (botMember && role.position >= botMember.roles.highest.position) {
    return {
      success: false,
      action:  null,
      role,
      error:   `I cannot assign the **${role.name}** role because it is at or above my highest role in the hierarchy. Please move my role above **${role.name}** in Server Settings → Roles.`,
    };
  }

  // ── 5. Self-assignment guard ────────────────────────────
  //
  // Prevent staff from assigning roles to themselves — not
  // catastrophic, but a bad look and a potential abuse vector.
  if (target.id === moderator.id) {
    return {
      success: false,
      action:  null,
      role,
      error:   'You cannot assign or remove a role from yourself.',
    };
  }

  // ── 6. Bot target guard ─────────────────────────────────
  //
  // Assigning roles to bots is rarely intentional from a
  // moderation-style command.  We block it explicitly rather
  // than letting it succeed silently.
  if (target.user.bot) {
    return {
      success: false,
      action:  null,
      role,
      error:   `<@${target.id}> is a bot. Role commands can only be used on human members.`,
    };
  }

  // ── 7. Toggle: add if missing, remove if present ────────
  //
  // GuildMember#roles.cache.has() is an in-memory Map lookup —
  // no API call.  The subsequent add/remove each make one
  // PATCH request.  We await them so any permission error from
  // Discord surfaces in our catch below rather than silently.
  const hasRole = target.roles.cache.has(roleId);
  const action  = hasRole ? 'removed' : 'given';

  try {
    const auditReason = `[F.R.I.D.A.Y Role System] ${CATEGORY_META[category]?.label} role ${action} by ${moderator.user.tag}`;

    if (hasRole) {
      await target.roles.remove(role, auditReason);
    } else {
      await target.roles.add(role, auditReason);
    }
  } catch (err) {
    return {
      success: false,
      action:  null,
      role,
      error:   `Failed to ${hasRole ? 'remove' : 'add'} the role: \`${err.message}\``,
    };
  }

  // ── 8. Optional mod-log ─────────────────────────────────
  if (rg.logActions !== false) {
    await postRoleLog({ guild, target, moderator, role, category, action, settings });
  }

  return { success: true, action, role, error: null };
}

// ── Internal: post a role-action log embed ─────────────────────
async function postRoleLog({ guild, target, moderator, role, category, action, settings }) {
  try {
    const channelId = settings.modLogChannelId ?? process.env.MOD_LOG_CHANNEL_ID;
    if (!channelId) return;

    const channel = await guild.channels.fetch(channelId).catch(() => null);
    if (!channel?.isTextBased()) return;

    const meta   = CATEGORY_META[category] ?? { label: category, emoji: '🏷️', color: COLORS.PRIMARY };
    const isGive = action === 'given';

    const embed = new EmbedBuilder()
      .setColor(isGive ? meta.color : 0x2B2D31)
      .setAuthor({
        name:    `${meta.emoji}  Role ${isGive ? 'Assigned' : 'Removed'}  —  ${meta.label}`,
        iconURL: guild.iconURL() ?? undefined,
      })
      .addFields(
        { name: `${isGive ? '➕' : '➖'}  ${isGive ? 'Received' : 'Lost'} Role`, value: `<@&${role.id}> (${meta.label})`, inline: true  },
        { name: '👤  Member',     value: `<@${target.id}>\n\`${target.user.tag}\``,    inline: true  },
        { name: '🛡️  Assigned by', value: `<@${moderator.id}>\n\`${moderator.user.tag}\``, inline: true },
      )
      .setThumbnail(target.displayAvatarURL({ size: 64 }))
      .setTimestamp()
      .setFooter({ text: 'F.R.I.D.A.Y  •  Role System' });

    await channel.send({ embeds: [embed] });
  } catch (err) {
    // Log posting failure should never surface to the command user.
    console.error('[RoleSystem] Failed to post role log:', err.message);
  }
}

/**
 * Returns a human-readable summary of what is and isn't
 * configured for a guild.  Used by /roleconfig status.
 *
 * @param {string} guildId
 * @param {Guild}  guild    — needed to resolve role names
 * @returns {Promise<Object>}  — { category: { roleId, roleName, configured } }
 */
async function getConfigStatus(guildId, guild) {
  const settings  = await GuildSettings.forGuild(guildId);
  const rg        = settings.roleGiving ?? {};
  const categories = Object.keys(CATEGORY_META);
  const result    = {};

  for (const cat of categories) {
    const roleId = rg[roleIdField(cat)];
    let roleName = null;
    if (roleId) {
      const role = guild.roles.cache.get(roleId) ?? await guild.roles.fetch(roleId).catch(() => null);
      roleName = role?.name ?? `Unknown (ID: ${roleId})`;
    }
    result[cat] = { roleId, roleName, configured: Boolean(roleId), meta: CATEGORY_META[cat] };
  }

  return { categories: result, settings: rg };
}

module.exports = { toggleRole, getConfigStatus, CATEGORY_META };