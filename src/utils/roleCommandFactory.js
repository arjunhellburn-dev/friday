// ─────────────────────────────────────────────────────────────
//  src/utils/roleCommandFactory.js  —  Command Template Engine
//
//  The five role commands (/staff, /friend, /vip, /guest, /girl)
//  are structurally identical.  The only differences between them
//  are the command name, the display label, and the emoji used
//  in the confirmation embed.  Duplicating five near-identical
//  files would violate the DRY principle and create five places
//  where a bug could hide.
//
//  Instead, this factory function accepts a category name and
//  returns a complete, fully-wired command module — the same
//  shape ({ data, execute }) that the command handler expects.
//  Each of the five command files is then just one line:
//
//    module.exports = require('../../utils/roleCommandFactory')('staff');
//
//  HOW THE CONFIRMATION EMBED WORKS
//  ──────────────────────────────────
//  The embed has three possible states:
//    GIVEN   — user gained the role.  Accent colour matches the
//              category (gold for VIP, green for Friend, etc.)
//    REMOVED — user lost the role.  Dark neutral colour so the
//              "removal" message feels clearly different.
//    ERROR   — something went wrong.  Red, with the reason.
//
//  The command is intentionally IMMEDIATE — no confirmation step
//  (unlike ban/kick which have a two-click flow).  Role giving is
//  a low-stakes, easily reversible action; an extra click would
//  slow staff down without meaningfully improving safety.
//
//  PERMISSION MODEL
//  ─────────────────
//  We check two things:
//    1. The actor's highest role position >= the configured
//       requiredRolePosition in guild settings.
//    2. The actor's role position > the target's role position
//       (you cannot manage someone who outranks you).
//  These mirror the existing moderation permission pattern so
//  server admins don't have to learn a separate system.
// ─────────────────────────────────────────────────────────────

const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  EmbedBuilder,
} = require('discord.js');
const GuildSettings   = require('../models/GuildSettings');
const { toggleRole, CATEGORY_META } = require('../services/roleGivingService');

/**
 * Creates a complete command module for a role category.
 *
 * @param  {string} category  — 'staff' | 'friend' | 'vip' | 'guest' | 'girl'
 * @returns {{ data: SlashCommandBuilder, execute: Function }}
 */
function createRoleCommand(category) {
  const meta = CATEGORY_META[category];

  if (!meta) {
    throw new Error(`[RoleCommandFactory] Unknown category: "${category}". Valid values: ${Object.keys(CATEGORY_META).join(', ')}`);
  }

  // ── Slash command definition ──────────────────────────────
  //
  // setDefaultMemberPermissions(0) means "no default permission" —
  // we handle our own permission checking rather than relying on
  // Discord's built-in gate.  This is intentional: we want our
  // custom role-position check (from GuildSettings) to be the
  // authority, not Discord's fixed permission flags.
  //
  // An alternative would be PermissionFlagsBits.ManageRoles, but
  // that would require every staff member to have ManageRoles which
  // is a much broader privilege than "can assign a designated role".
  const data = new SlashCommandBuilder()
    .setName(category)
    .setDescription(`${meta.emoji}  Give or remove the ${meta.label} role from a member.`)
    .setDMPermission(false)
    .addUserOption(opt =>
      opt
        .setName('user')
        .setDescription(`The member to give or remove the ${meta.label} role from.`)
        .setRequired(true)
    );

  // ── Command executor ──────────────────────────────────────
  async function execute(interaction, client) {
    // Defer ephemerally — the confirmation should only appear
    // for the staff member who ran the command, not the whole channel.
    await interaction.deferReply({ ephemeral: true });

    const targetUser     = interaction.options.getUser('user');
    const { guild, member: actorMember } = interaction;

    // ── Resolve target as GuildMember ──────────────────────
    //
    // interaction.options.getUser() gives us a User object (no
    // server-specific info).  We need the GuildMember to check
    // role positions and to call member.roles.add/remove().
    const targetMember = guild.members.cache.get(targetUser.id)
      ?? await guild.members.fetch(targetUser.id).catch(() => null);

    if (!targetMember) {
      return interaction.editReply({
        embeds: [errorEmbed(`<@${targetUser.id}> is not a member of this server.`)],
      });
    }

    // ── Permission check: actor must be staff ───────────────
    //
    // We load guild settings for the requiredRolePosition value.
    // If the actor is an Administrator, they bypass this check
    // entirely — admins always have full access.
    const settings = await GuildSettings.forGuild(guild.id);
    const requiredPos = settings.roleGiving?.requiredRolePosition ?? 1;

    const isAdmin = actorMember.permissions.has(PermissionFlagsBits.Administrator);
    const hasRequiredRole = actorMember.roles.highest.position >= requiredPos;

    if (!isAdmin && !hasRequiredRole) {
      return interaction.editReply({
        embeds: [errorEmbed(
          `You need a role at position **${requiredPos}** or higher to use role commands.\nAn Administrator can adjust this threshold with \`/roleconfig permission <position>\`.`
        )],
      });
    }

    // ── Hierarchy check: cannot act on higher-ranked members ─
    //
    // If someone with a lower role tried to remove a senior
    // moderator's Staff tag, that would be a privilege escalation.
    // We enforce the same "your highest role must beat theirs"
    // rule that moderation commands use.
    if (
      !isAdmin &&
      targetMember.roles.highest.position >= actorMember.roles.highest.position
    ) {
      return interaction.editReply({
        embeds: [errorEmbed(
          `You cannot manage roles for **${targetUser.tag}** because their highest role is equal to or above yours.`
        )],
      });
    }

    // ── Delegate to the service ─────────────────────────────
    const result = await toggleRole({
      guild,
      target:    targetMember,
      moderator: actorMember,
      category,
      client,
    });

    if (!result.success) {
      return interaction.editReply({
        embeds: [errorEmbed(result.error)],
      });
    }

    // ── Build the confirmation embed ────────────────────────
    const isGiven   = result.action === 'given';
    const roleLabel = `<@&${result.role.id}>`;

    const embed = new EmbedBuilder()
      .setColor(isGiven ? meta.color : 0x2B2D31)  // accent vs dark for removal
      .setAuthor({
        name:    `${meta.emoji}  ${meta.label} Role ${isGiven ? 'Granted' : 'Removed'}`,
        iconURL: targetUser.displayAvatarURL({ size: 64 }),
      })
      .setDescription(
        isGiven
          ? `✅  <@${targetUser.id}> has been given the ${roleLabel} role.`
          : `➖  The ${roleLabel} role has been removed from <@${targetUser.id}>.`
      )
      .addFields(
        { name: '👤  Member',   value: `${targetUser.tag}\n\`${targetUser.id}\``, inline: true },
        { name: '🏷️  Role',     value: result.role.name,                         inline: true },
        { name: '🔄  Action',   value: isGiven ? '➕ Given' : '➖ Removed',       inline: true },
      )
      .setThumbnail(targetUser.displayAvatarURL({ size: 128 }))
      .setTimestamp()
      .setFooter({ text: `F.R.I.D.A.Y  •  Role System  •  by ${interaction.user.tag}` });

    return interaction.editReply({ embeds: [embed] });
  }

  return { data, execute };
}

// ── Local embed helper ────────────────────────────────────────
function errorEmbed(description) {
  return new EmbedBuilder()
    .setColor(0xED4245)
    .setTitle('❌  Role Action Failed')
    .setDescription(description)
    .setTimestamp()
    .setFooter({ text: 'F.R.I.D.A.Y  •  Role System' });
}

module.exports = createRoleCommand;