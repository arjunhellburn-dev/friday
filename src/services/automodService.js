// ─────────────────────────────────────────────────────────────
//  src/services/automodService.js  —  Shared Auto-Mod Engine
//
//  This service is the "sentencing judge" for all three
//  protection systems.  Detection services (antiNuke, antiSpam,
//  wordBlacklist) call this when they identify a violation.
//  This service:
//    1. Applies the appropriate punishment via Discord's API
//    2. Creates an Infraction record (so it appears in /warnings)
//    3. Posts a rich log embed to the configured channel
//    4. Returns a result object the caller can use for feedback
//
//  WHY route through this instead of calling moderationService?
//  ─────────────────────────────────────────────────────────────
//  moderationService is designed for *human-initiated* actions
//  with a confirmation flow.  Auto-mod actions are immediate —
//  there's no "confirm ban" step when someone is nuking the
//  server.  This service is the streamlined, no-confirmation-
//  needed variant that auto-mod systems need.
//
//  Both services ultimately write to the same Infraction
//  collection and the same mod-log channel, so the audit trail
//  is unified and moderators can use /warnings to see both
//  manual and automated actions for any user.
// ─────────────────────────────────────────────────────────────

const { EmbedBuilder, PermissionFlagsBits } = require('discord.js');
const Infraction = require('../models/Infraction');
const { COLORS, EMOJI, formatDuration } = require('../utils/embedBuilder');

// ── Dangerous permissions (used by anti-nuke permission check) ─
// These are the permissions that, if suddenly granted to a role,
// could be leveraged to attack the server.  We flag role edits
// that add any of these.
const DANGEROUS_PERMISSIONS = [
  PermissionFlagsBits.Administrator,
  PermissionFlagsBits.ManageGuild,
  PermissionFlagsBits.ManageRoles,
  PermissionFlagsBits.ManageChannels,
  PermissionFlagsBits.ManageWebhooks,
  PermissionFlagsBits.BanMembers,
  PermissionFlagsBits.KickMembers,
];

/**
 * The single function all protection services call.
 *
 * @param {Object}  opts
 *   client       — The Discord Client (to get bot user for audit entries)
 *   guild        — The Guild where the violation occurred
 *   target       — GuildMember or User being punished
 *   punishment   — 'warn' | 'mute' | 'kick' | 'ban' | 'strip_roles'
 *   reason       — Human-readable reason for the action
 *   duration     — ms for mutes, null otherwise
 *   system       — 'ANTINUKE' | 'ANTISPAM' | 'BLACKLIST' (for log display)
 *   logChannelId — Optional override channel for this system's logs
 *   deleteMsg    — Optional message object to delete before punishing
 *   extraFields  — Optional extra embed fields for context (array of {name, value})
 *
 * @returns {Promise<{ success: boolean, caseId?: number, error?: string }>}
 */
async function punish({ client, guild, target, punishment, reason, duration = null, system, logChannelId, deleteMsg = null, extraFields = [] }) {
  // If the target is a user ID string rather than a member/user object,
  // attempt to resolve it.  Guards against callers passing raw IDs.
  let member = target;
  if (typeof target === 'string') {
    member = await guild.members.fetch(target).catch(() => null);
    if (!member) return { success: false, error: 'Could not resolve target member.' };
  }

  const userId  = member.id ?? member.user?.id;
  const userTag = member.user?.tag ?? member.tag ?? `<@${userId}>`;

  // ── Delete the triggering message first ────────────────────
  // We do this BEFORE the punishment so there's no gap where
  // the message is visible after the user is banned.
  if (deleteMsg?.deletable) {
    await deleteMsg.delete().catch(() => {}); // ignore if already deleted
  }

  // ── Execute the Discord-side action ────────────────────────
  let success = true;
  let errorMsg = null;

  try {
    switch (punishment) {
      case 'ban':
        await guild.bans.create(userId, {
          reason: `[F.R.I.D.A.Y AutoMod — ${system}] ${reason}`,
          deleteMessageSeconds: 86400, // purge last 24h of messages
        });
        break;

      case 'kick':
        if (member.kickable) {
          await member.kick(`[F.R.I.D.A.Y AutoMod — ${system}] ${reason}`);
        } else {
          errorMsg = 'Member is not kickable (role hierarchy).';
          success = false;
        }
        break;

      case 'mute':
        if (member.moderatable) {
          // Cap at 28 days (Discord API maximum for timeouts).
          const clampedDuration = Math.min(duration ?? 600_000, 28 * 24 * 60 * 60 * 1000);
          await member.timeout(clampedDuration, `[F.R.I.D.A.Y AutoMod — ${system}] ${reason}`);
        } else {
          errorMsg = 'Member is not moderatable (role hierarchy).';
          success = false;
        }
        break;

      case 'strip_roles': {
        // Strip all non-managed, non-everyone roles.
        // Managed roles (e.g. from integrations) cannot be removed manually.
        // This is the anti-nuke "emergency stop" — we don't ban the user
        // (they may be a genuine admin who got compromised) but we
        // immediately remove all their power.
        if (member.manageable) {
          const removable = member.roles.cache.filter(r =>
            r.id !== guild.id && !r.managed
          );
          await member.roles.remove(removable, `[F.R.I.D.A.Y AutoMod — ${system}] ${reason}`);
        } else {
          errorMsg = 'Member roles could not be stripped (role hierarchy).';
          success = false;
        }
        break;
      }

      case 'warn':
        // Warn = no Discord action, just a DB record + log embed + DM.
        // Fall through to the record/log section below.
        break;

      default:
        errorMsg = `Unknown punishment type: ${punishment}`;
        success = false;
    }
  } catch (err) {
    errorMsg = err.message;
    success = false;
  }

  // ── Attempt to DM the user ─────────────────────────────────
  // Best-effort — if the DM fails (user has DMs off), carry on.
  if (success) {
    const dmEmbed = new EmbedBuilder()
      .setColor(punishment === 'warn' ? COLORS.WARNING : COLORS.DANGER)
      .setTitle(`🤖  AutoMod Action — ${guild.name}`)
      .setDescription(`You have been automatically **${punishment}**${punishment === 'mute' ? `d for ${formatDuration(duration)}` : punishment === 'ban' ? 'ned' : 'ed'} by F.R.I.D.A.Y.`)
      .addFields(
        { name: 'Reason',  value: reason,          inline: false },
        { name: 'System',  value: system,           inline: true },
        ...(duration ? [{ name: 'Duration', value: formatDuration(duration), inline: true }] : []),
      )
      .setFooter({ text: 'If you believe this is a mistake, contact a server administrator.' })
      .setTimestamp();

    await member.send?.({ embeds: [dmEmbed] }).catch(() => {});
  }

  // ── Record the infraction ──────────────────────────────────
  let caseId = null;
  try {
    const typeMap = {
      ban:         'BAN',
      kick:        'KICK',
      mute:        'MUTE',
      strip_roles: 'KICK', // closest semantic match
      warn:        'WARN',
    };

    const caseNum = await Infraction.nextCaseId(guild.id);
    caseId = caseNum;

    await Infraction.create({
      caseId:       caseNum,
      guildId:      guild.id,
      targetId:     userId,
      targetTag:    userTag,
      moderatorId:  client.user.id,
      moderatorTag: client.user.tag,
      type:         typeMap[punishment] ?? 'WARN',
      reason:       `[AutoMod — ${system}] ${reason}`,
      duration:     punishment === 'mute' ? duration : null,
      expiresAt:    punishment === 'mute' && duration ? new Date(Date.now() + duration) : null,
      active:       true,
    });
  } catch (err) {
    console.error('[AutoMod] Failed to create infraction record:', err.message);
  }

  // ── Post the mod-log embed ─────────────────────────────────
  await postAutomodLog({
    guild, client, target: member, punishment, reason, duration,
    system, caseId, success, errorMsg, logChannelId, extraFields,
  });

  return { success, caseId, error: errorMsg };
}

// ── Internal log poster ────────────────────────────────────────
async function postAutomodLog({ guild, client, target, punishment, reason, duration, system, caseId, success, errorMsg, logChannelId, extraFields }) {
  try {
    // Resolve the log channel: system-specific → guild mod-log → give up.
    const GuildSettings = require('../models/GuildSettings');
    const settings = await GuildSettings.forGuild(guild.id);
    const channelId = logChannelId || settings.modLogChannelId || process.env.MOD_LOG_CHANNEL_ID;
    if (!channelId) return;

    const channel = await guild.channels.fetch(channelId).catch(() => null);
    if (!channel?.isTextBased()) return;

    const systemColors = {
      ANTINUKE:  0xED4245,  // red — structural attacks
      ANTISPAM:  0xFEE75C,  // yellow — flooding
      BLACKLIST: 0xEB459E,  // fuchsia — content violations
    };

    const systemEmojis = {
      ANTINUKE:  '🛡️',
      ANTISPAM:  '🚫',
      BLACKLIST: '🔇',
    };

    const userId  = target.id ?? target.user?.id;
    const userTag = target.user?.tag ?? target.tag ?? `<@${userId}>`;

    const punishmentLabel = {
      ban:        '🔨 Banned',
      kick:       '👢 Kicked',
      mute:       '🔇 Muted',
      strip_roles:'⚡ Roles Stripped',
      warn:       '⚠️ Warned',
    }[punishment] ?? punishment;

    const embed = new EmbedBuilder()
      .setColor(success ? (systemColors[system] ?? COLORS.WARNING) : COLORS.DARK)
      .setAuthor({
        name:    `${systemEmojis[system] ?? '🤖'} AutoMod — ${system}${caseId ? `  •  Case #${caseId}` : ''}`,
        iconURL: guild.iconURL() ?? undefined,
      })
      .addFields(
        { name: 'Target',     value: `<@${userId}>\n\`${userTag}\``,   inline: true  },
        { name: 'Action',     value: punishmentLabel,                  inline: true  },
        { name: 'Status',     value: success ? '✅ Applied' : `❌ Failed: ${errorMsg}`, inline: true },
        { name: 'Reason',     value: reason,                           inline: false },
        ...(duration ? [{ name: 'Duration', value: formatDuration(duration), inline: true }] : []),
        ...(caseId   ? [{ name: 'Case ID',  value: `\`#${caseId}\``,          inline: true }] : []),
        ...extraFields,
      )
      .setThumbnail(target.displayAvatarURL?.({ size: 64 }) ?? null)
      .setTimestamp()
      .setFooter({ text: 'F.R.I.D.A.Y  •  Auto-Moderation' });

    await channel.send({ embeds: [embed] });
  } catch (err) {
    console.error('[AutoMod] Failed to post log embed:', err.message);
  }
}

// ── Exported helpers ───────────────────────────────────────────
// Exposed so other services can use them without importing
// the full automod module.
module.exports = { punish, DANGEROUS_PERMISSIONS };