// ─────────────────────────────────────────────────────────────
//  src/utils/commandHelper.js  —  Shared Command Flow Logic
//
//  Every moderation command follows the EXACT same sequence:
//    1. Defer the reply (buy time for async work)
//    2. Resolve the target user/member from the interaction
//    3. Check the moderator's own permissions
//    4. Check the hierarchy (can you act on this target?)
//    5. Check the bot's permissions
//    6. Build a confirmation embed + components
//    7. Store the pending action
//    8. Show the confirmation to the moderator
//
//  Without this helper, that 8-step sequence would be copy-
//  pasted into every command file.  With it, each command file
//  is reduced to: "define the slash command data + call initModerationFlow()".
//
//  This is the DRY (Don't Repeat Yourself) principle applied to
//  Discord bot architecture.
// ─────────────────────────────────────────────────────────────

const { PermissionFlagsBits } = require('discord.js');
const { isModerator, canActOn, botHasPermission } = require('./permissions');
const { confirmationEmbed, errorEmbed }            = require('./embedBuilder');
const {
  buildConfirmationComponents,
  buildReasonSelectMenu,
} = require('./componentBuilder');
const GuildSettings = require('../models/GuildSettings');

/**
 * Orchestrates the full pre-execution moderation flow.
 *
 * @param {ChatInputCommandInteraction} interaction
 * @param {Client}  client
 * @param {Object}  opts
 *   type          — 'BAN' | 'TEMPBAN' | 'KICK' | 'MUTE' | 'WARN' | 'UNMUTE'
 *   targetUser    — User object (from interaction.options.getUser)
 *   reason        — string (from interaction.options.getString, may be null)
 *   duration      — ms number or null
 *   requiredBotPermission — PermissionFlagsBits constant the bot needs
 *   deleteMessages — (ban only) number of days
 */
async function initModerationFlow(interaction, client, opts) {
  const {
    type,
    targetUser,
    reason       = 'No reason provided.',
    duration     = null,
    requiredBotPermission,
    deleteMessages = 0,
  } = opts;

  // Defer ephemerally — the confirmation is only for the moderator.
  await interaction.deferReply({ ephemeral: true });

  const { guild, member: moderatorMember } = interaction;

  // ── 1. Resolve the target as a GuildMember (may fail for bans) ──
  let targetMember = guild.members.cache.get(targetUser.id);
  if (!targetMember) {
    // Attempt a fresh API fetch — member may not be in cache yet.
    targetMember = await guild.members.fetch(targetUser.id).catch(() => null);
  }

  // For BAN, the target doesn't need to be IN the guild.
  // For everything else, they must be a current member.
  if (!targetMember && !['BAN', 'TEMPBAN', 'UNBAN'].includes(type)) {
    return interaction.editReply({
      embeds: [errorEmbed('Member Not Found', `<@${targetUser.id}> is not a member of this server.`)],
    });
  }

  // ── 2. Permission checks ───────────────────────────────────
  const modCheck = await isModerator(moderatorMember);
  if (!modCheck.allowed) {
    return interaction.editReply({ embeds: [errorEmbed('Permission Denied', modCheck.reason)] });
  }

  // Hierarchy check only applies when target is a guild member.
  if (targetMember) {
    const hierarchyCheck = canActOn(moderatorMember, targetMember, client);
    if (!hierarchyCheck.allowed) {
      return interaction.editReply({ embeds: [errorEmbed('Hierarchy Error', hierarchyCheck.reason)] });
    }
  }

  // Bot permission check.
  if (requiredBotPermission) {
    const botCheck = botHasPermission(guild, requiredBotPermission);
    if (!botCheck.allowed) {
      return interaction.editReply({ embeds: [errorEmbed('Bot Missing Permission', botCheck.reason)] });
    }
  }

  // ── 3. Store the pending action ────────────────────────────
  // We use the interaction ID as a unique key — it is guaranteed
  // unique by Discord's snowflake ID system, and it has a natural
  // TTL: Discord interaction tokens expire after 15 minutes,
  // after which the buttons become non-functional anyway.
  if (!client.pendingActions) client.pendingActions = new Map();

  const pendingKey = interaction.id;
  client.pendingActions.set(pendingKey, {
    type,
    target:        targetMember ?? targetUser,  // prefer member for hierarchy info
    moderatorId:   interaction.user.id,
    reason:        reason ?? 'No reason provided.',
    duration,
    deleteMessages,
  });

  // ── 3.1 TTL Cleanup ─────────────────────────────────────────
  // Automatically remove the pending action after 15 minutes to
  // prevent memory leaks if the moderator never clicks a button.
  setTimeout(() => {
    if (client.pendingActions.has(pendingKey)) {
      client.pendingActions.delete(pendingKey);
    }
  }, 15 * 60 * 1000);

  // ── 4. Fetch reason presets for the guild ─────────────────
  const settings    = await GuildSettings.forGuild(guild.id);
  const presets     = settings.reasonPresets ?? [];

  // ── 5. Build and show the confirmation embed ───────────────
  const embed       = confirmationEmbed({
    type,
    target:   targetMember ?? targetUser,
    reason:   reason ?? 'No reason provided.',
    duration,
  });

  const components  = [
    ...buildConfirmationComponents(pendingKey),
    ...(presets.length ? [buildReasonSelectMenu(pendingKey, presets)] : []),
  ];

  return interaction.editReply({ embeds: [embed], components });
}

module.exports = { initModerationFlow };