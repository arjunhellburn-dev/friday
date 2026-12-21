// ─────────────────────────────────────────────────────────────
//  src/utils/embedBuilder.js  —  F.R.I.D.A.Y Visual Language
//
//  Every embed the bot sends passes through this file.  Keeping
//  all visual decisions here means:
//    • Consistency — one colour tweak updates every embed.
//    • Testability — you can unit-test embed output without
//      needing a live Discord connection.
//    • Designer hand-off — a designer can scan this one file
//      and understand the entire visual vocabulary.
//
//  Design vocabulary:
//    COLORS  — each action type has a dedicated colour so mods
//              can recognise the severity at a glance.
//    EMOJIS  — inline icons make embeds scannable without
//              relying on colour alone (accessibility).
//    FIELDS  — structured field layout so information is always
//              in the same position across every action type.
// ─────────────────────────────────────────────────────────────

const { EmbedBuilder } = require('discord.js');
const config = require('../config');

// ── Colour palette ────────────────────────────────────────────
// Using Discord's brand palette as a base keeps embeds feeling
// native to the platform rather than jarring.
const COLORS = {
  PRIMARY:  0x5865F2,   // Blurple — general info, neutral actions
  SUCCESS:  0x57F287,   // Green   — positive outcomes (unban, unmute)
  WARNING:  0xFEE75C,   // Yellow  — warn, mute
  DANGER:   0xED4245,   // Red     — ban, kick
  INFO:     0xEB459E,   // Fuchsia — tips, appeal prompts
  DARK:     0x2B2D31,   // Dark    — log embeds (subtle, professional)
};

// ── Emoji set ─────────────────────────────────────────────────
// Using Unicode emoji ensures these render identically on all
// platforms.  Custom server emojis would require the bot to be
// in the guild that hosts them, which breaks portability.
const EMOJI = {
  BAN:     config.emoji.ban,
  KICK:    config.emoji.kick,
  MUTE:    config.emoji.mute,
  UNMUTE:  config.emoji.unmute,
  UNBAN:   config.emoji.unban,
  WARN:    config.emoji.warn,
  CLEAR:   config.emoji.clear,
  LOCK:    config.emoji.lock,
  UNLOCK:  config.emoji.unlock,
  LOG:     config.emoji.log,
  ERROR:   config.emoji.error,
  SUCCESS: config.emoji.success,
  INFO:    config.emoji.info,
  CASE:    config.emoji.case,
  CLOCK:   config.emoji.clock,
  USER:    config.emoji.user,
  MOD:     config.emoji.mod,
};

// ── Internal base builder ─────────────────────────────────────
//
// Every public function calls this to ensure a consistent footer
// and timestamp on every single embed — no embed goes out "bare".
function base(color) {
  return new EmbedBuilder()
    .setColor(color)
    .setTimestamp()
    .setFooter({ text: 'F.R.I.D.A.Y  •  Moderation System' });
}

// ── formatDuration ────────────────────────────────────────────
//
// Converts a millisecond value into a human-readable string.
// We do this here (not in each command) so the format is always
// identical across ban embeds, mute embeds, and log embeds.
function formatDuration(ms) {
  if (!ms) return 'Permanent';
  const seconds = Math.floor(ms / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours   = Math.floor(minutes / 60);
  const days    = Math.floor(hours   / 24);

  if (days)    return `${days}d ${hours % 24}h`;
  if (hours)   return `${hours}h ${minutes % 60}m`;
  if (minutes) return `${minutes}m ${seconds % 60}s`;
  return `${seconds}s`;
}

// ════════════════════════════════════════════════════════════════
//  PUBLIC BUILDERS
//  Each function returns a fully configured EmbedBuilder.
//  Callers spread additional fields or edit the title as needed.
// ════════════════════════════════════════════════════════════════

// ── modActionEmbed ─────────────────────────────────────────────
//
// The main embed shown to the moderator after an action succeeds.
// All fields are laid out in a consistent 2-column grid so
// moderators always know where to look for each piece of info.
//
// @param {Object} opts
//   type        — 'BAN' | 'KICK' | 'MUTE' | 'WARN' | ...
//   target      — GuildMember or User object of the punished user
//   moderator   — User object of the moderator
//   reason      — string
//   duration    — ms number or null
//   caseId      — integer
function modActionEmbed({ type, target, moderator, reason, duration, caseId }) {
  const colorMap = {
    BAN:    COLORS.DANGER,
    TEMPBAN:COLORS.DANGER,
    KICK:   COLORS.DANGER,
    MUTE:   COLORS.WARNING,
    WARN:   COLORS.WARNING,
    UNMUTE: COLORS.SUCCESS,
    UNBAN:  COLORS.SUCCESS,
  };

  const emoji = EMOJI[type] ?? EMOJI.LOG;
  const color = colorMap[type] ?? COLORS.PRIMARY;

  return base(color)
    .setAuthor({
      name:    `${emoji}  ${formatType(type)}  •  Case #${caseId}`,
      iconURL: target.displayAvatarURL?.() ?? undefined,
    })
    .setThumbnail(target.displayAvatarURL?.({ size: 128 }) ?? null)
    .addFields(
      { name: `${EMOJI.USER}  Target`,    value: `${target.tag ?? target.user?.tag ?? 'Unknown'}\n\`${target.id}\``,          inline: true },
      { name: `${EMOJI.MOD}  Moderator`, value: `${moderator.tag}\n\`${moderator.id}\``,                                     inline: true },
      { name: '\u200B', value: '\u200B', inline: true }, // spacer to force next row
      { name: `${EMOJI.LOG}  Reason`,    value: reason,                                                                       inline: false },
      { name: `${EMOJI.CLOCK}  Duration`, value: formatDuration(duration),                                                   inline: true },
      { name: `${EMOJI.CASE}  Case ID`,  value: `\`#${caseId}\``,                                                            inline: true },
    );
}

// ── confirmationEmbed ─────────────────────────────────────────
//
// The embed shown in the confirmation step before executing an
// action.  Uses a slightly muted styling so it feels like a
// "draft" rather than a completed action.
function confirmationEmbed({ type, target, reason, duration }) {
  return base(COLORS.WARNING)
    .setTitle(`${EMOJI[type] ?? '⚠️'}  Confirm ${formatType(type)}`)
    .setDescription(`You are about to **${formatType(type)}** ${target.tag ?? target.user?.tag ?? 'this user'}.`)
    .addFields(
      { name: 'Target',   value: `<@${target.id}> • \`${target.id}\``, inline: true },
      { name: 'Duration', value: formatDuration(duration),              inline: true },
      { name: 'Reason',   value: reason,                                inline: false },
    )
    .setThumbnail(target.displayAvatarURL?.({ size: 64 }) ?? null);
}

// ── errorEmbed ────────────────────────────────────────────────
//
// A standardised error embed used by every command's catch block
// and permission check failure.  The description should always
// be written in plain English — no stack traces shown to users.
function errorEmbed(title, description) {
  return base(COLORS.DANGER)
    .setTitle(`${EMOJI.ERROR}  ${title}`)
    .setDescription(description);
}

// ── successEmbed ─────────────────────────────────────────────
function successEmbed(title, description) {
  return base(COLORS.SUCCESS)
    .setTitle(`${EMOJI.SUCCESS}  ${title}`)
    .setDescription(description);
}

// ── infoEmbed ─────────────────────────────────────────────────
function infoEmbed(title, description) {
  return base(COLORS.PRIMARY)
    .setTitle(`${EMOJI.INFO}  ${title}`)
    .setDescription(description);
}

// ── logEmbed ─────────────────────────────────────────────────
//
// The embed sent to the mod-log channel.  It mirrors modActionEmbed
// but uses a dark background so it stands apart visually from the
// ephemeral confirmation seen by the moderator.
function logEmbed({ type, target, moderator, reason, duration, caseId, guild }) {
  const emoji = EMOJI[type] ?? EMOJI.LOG;

  return base(COLORS.DARK)
    .setAuthor({
      name:    `${emoji}  ${formatType(type)}  •  Case #${caseId}`,
      iconURL: guild?.iconURL() ?? undefined,
    })
    .addFields(
      { name: 'Target',    value: `<@${target.id}>\n\`${target.id}\``,         inline: true  },
      { name: 'Moderator', value: `<@${moderator.id}>\n\`${moderator.id}\``,   inline: true  },
      { name: 'Duration',  value: formatDuration(duration),                     inline: true  },
      { name: 'Reason',    value: reason,                                        inline: false },
      { name: 'Case ID',   value: `\`#${caseId}\``,                            inline: true  },
    )
    .setThumbnail(target.displayAvatarURL?.({ size: 64 }) ?? null);
}

// ── warningsEmbed ─────────────────────────────────────────────
//
// The paginated infraction history embed for /warnings.
// Each infraction becomes one field so the layout is compact
// and easy to scan.
function warningsEmbed({ target, infractions, guild }) {
  const embed = base(COLORS.PRIMARY)
    .setTitle(`${EMOJI.WARN}  Infractions for ${target.tag ?? 'Unknown User'}`)
    .setDescription(
      infractions.length === 0
        ? '✅  This user has a clean record.'
        : `Found **${infractions.length}** infraction(s).`
    )
    .setThumbnail(target.displayAvatarURL?.({ size: 128 }) ?? null);

  // Only add the most recent 10 to avoid hitting the 6000-character embed limit.
  const recent = infractions.slice(-10).reverse();
  for (const inf of recent) {
    const status = inf.active ? '🟢 Active' : '🔴 Expired';
    embed.addFields({
      name:  `Case #${inf.caseId}  •  ${formatType(inf.type)}  •  ${status}`,
      value: `**Reason:** ${inf.reason}\n**Moderator:** <@${inf.moderatorId}>\n**Duration:** ${formatDuration(inf.duration)}\n**Date:** <t:${Math.floor(new Date(inf.createdAt).getTime() / 1000)}:R>`,
    });
  }

  if (infractions.length > 10) {
    embed.setFooter({ text: `Showing most recent 10 of ${infractions.length}  •  F.R.I.D.A.Y` });
  }

  return embed;
}

// ── DM notification embed ─────────────────────────────────────
//
// Sent directly to the punished user when NOTIFY_USERS_ON_PUNISH
// is enabled.  Omits the moderator's identity for privacy.
function dmEmbed({ type, guild, reason, duration }) {
  const colorMap = {
    BAN: COLORS.DANGER, TEMPBAN: COLORS.DANGER,
    KICK: COLORS.DANGER, MUTE: COLORS.WARNING,
    WARN: COLORS.WARNING,
  };

  const verbMap = {
    BAN: 'banned', TEMPBAN: 'temporarily banned',
    KICK: 'kicked', MUTE: 'muted',
    WARN: 'warned',
  };

  const verb = verbMap[type] ?? 'punished';

  return base(colorMap[type] ?? COLORS.WARNING)
    .setTitle(`${EMOJI[type] ?? '⚠️'}  You have been ${verb} in ${guild.name}`)
    .addFields(
      { name: 'Reason',   value: reason,                  inline: false },
      { name: 'Duration', value: formatDuration(duration), inline: true  },
      { name: 'Server',   value: guild.name,               inline: true  },
    )
    .setDescription('If you believe this action was made in error, please reach out to the server staff.')
    .setThumbnail(guild.iconURL({ size: 64 }) ?? null);
}

// ── Helpers ───────────────────────────────────────────────────

/**
 * Converts internal types to human-readable strings.
 * e.g. 'TEMPBAN' -> 'Temp Ban', 'MUTE' -> 'Mute'
 */
function formatType(type) {
  if (!type) return 'Unknown';

  const labels = {
    BAN:     'Ban',
    TEMPBAN: 'Temp Ban',
    KICK:    'Kick',
    MUTE:    'Mute',
    UNMUTE:  'Unmute',
    UNBAN:   'Unban',
    WARN:    'Warning',
  };

  return labels[type] ?? type.split('_').map(w => w[0].toUpperCase() + w.slice(1).toLowerCase()).join(' ');
}

module.exports = {
  COLORS,
  EMOJI,
  formatDuration,
  formatType,
  modActionEmbed,
  confirmationEmbed,
  errorEmbed,
  successEmbed,
  infoEmbed,
  logEmbed,
  warningsEmbed,
  dmEmbed,
};