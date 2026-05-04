// ─────────────────────────────────────────────────────────────
//  src/commands/roles/roleconfig.js  —  /roleconfig command
//
//  This is the admin-only setup command that must be run ONCE
//  before any role-giving commands can work.  It maps each
//  named category (staff, friend, vip, guest, girl) to an
//  actual Discord role in the server.
//
//  WHY a separate setup command instead of inline configuration?
//  ─────────────────────────────────────────────────────────────
//  The role-giving commands (/staff, /friend, etc.) need to stay
//  simple — one argument (@user), instant feedback.  If we
//  baked configuration into those commands it would mean either:
//    a) Every command has an optional "which role?" parameter
//       that staff have to fill in every single time, OR
//    b) A confusing dual-mode command that sometimes assigns and
//       sometimes configures.
//
//  A dedicated /roleconfig command is much cleaner: admins run
//  it once, the mappings live in the database, and from that
//  point forward the role commands "just know" which role to use.
//
//  SUBCOMMAND STRUCTURE:
//    /roleconfig set <category> <role>   — Map a category to a role
//    /roleconfig unset <category>        — Clear a category mapping
//    /roleconfig status                  — Show all current mappings
//    /roleconfig permission <position>   — Set minimum role position
//    /roleconfig logging <true|false>    — Toggle mod-log entries
// ─────────────────────────────────────────────────────────────

const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  EmbedBuilder,
} = require('discord.js');
const GuildSettings    = require('../../models/GuildSettings');
const { getConfigStatus, CATEGORY_META } = require('../../services/roleGivingService');
const { COLORS }       = require('../../utils/embedBuilder');

// Build a choices array for the category option from CATEGORY_META.
// Doing this from the single source of truth means if we add a new
// category to CATEGORY_META, it automatically appears here without
// any manual update.
const CATEGORY_CHOICES = Object.entries(CATEGORY_META).map(([value, meta]) => ({
  name: `${meta.emoji}  ${meta.label}`,
  value,
}));

module.exports = {
  data: new SlashCommandBuilder()
    .setName('roleconfig')
    .setDescription('⚙️  Configure the Role Giving system (Admin only).')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .setDMPermission(false)

    // ── /roleconfig set ───────────────────────────────────
    .addSubcommand(sub =>
      sub
        .setName('set')
        .setDescription('Assign a Discord role to a category.')
        .addStringOption(opt =>
          opt
            .setName('category')
            .setDescription('Which category to configure.')
            .setRequired(true)
            .addChoices(...CATEGORY_CHOICES)
        )
        .addRoleOption(opt =>
          opt
            .setName('role')
            .setDescription('The Discord role to assign to this category.')
            .setRequired(true)
        )
    )

    // ── /roleconfig unset ─────────────────────────────────
    .addSubcommand(sub =>
      sub
        .setName('unset')
        .setDescription('Remove the role mapping for a category.')
        .addStringOption(opt =>
          opt
            .setName('category')
            .setDescription('Which category to clear.')
            .setRequired(true)
            .addChoices(...CATEGORY_CHOICES)
        )
    )

    // ── /roleconfig status ────────────────────────────────
    .addSubcommand(sub =>
      sub
        .setName('status')
        .setDescription('Show all current role category mappings.')
    )

    // ── /roleconfig permission ────────────────────────────
    .addSubcommand(sub =>
      sub
        .setName('permission')
        .setDescription('Set the minimum role position required to use role-giving commands.')
        .addIntegerOption(opt =>
          opt
            .setName('position')
            .setDescription('Minimum role position (0 = everyone, higher = more restrictive).')
            .setRequired(true)
            .setMinValue(0)
            .setMaxValue(999)
        )
    )

    // ── /roleconfig logging ───────────────────────────────
    .addSubcommand(sub =>
      sub
        .setName('logging')
        .setDescription('Toggle whether role assignments are logged to the mod-log channel.')
        .addBooleanOption(opt =>
          opt
            .setName('enabled')
            .setDescription('true = log all role changes, false = silent.')
            .setRequired(true)
        )
    ),

  async execute(interaction, client) {
    await interaction.deferReply({ ephemeral: true });

    const sub      = interaction.options.getSubcommand();
    const { guild } = interaction;

    // Load (or create with defaults) the guild's settings document.
    const settings = await GuildSettings.forGuild(guild.id);

    // ── /roleconfig set ───────────────────────────────────
    if (sub === 'set') {
      const category = interaction.options.getString('category');
      const role     = interaction.options.getRole('role');
      const meta     = CATEGORY_META[category];

      // Safety: warn if the role is higher than the bot's own role.
      // We can't actually assign roles above our rank, so pre-warn
      // here rather than letting /staff @user fail mysteriously later.
      const botMember = guild.members.me;
      const botPos    = botMember?.roles.highest.position ?? 0;
      const rolePos   = role.position;

      let warningNote = '';
      if (rolePos >= botPos) {
        warningNote = `\n\n⚠️  **Warning:** The **${role.name}** role is at or above my highest role. I won't be able to assign it until you move my role above it in Server Settings → Roles.`;
      }

      // Also warn about managed roles (e.g. bot roles, Nitro Booster).
      if (role.managed) {
        return interaction.editReply({
          embeds: [errorEmbed(
            `**${role.name}** is a managed role (controlled by an integration or Discord itself). It cannot be assigned manually.`
          )],
        });
      }

      // Write the mapping to the database.
      // Mongoose's set() is used for nested paths to ensure
      // the change-tracking system registers the update correctly.
      const field = `roleGiving.${category}RoleId`;
      settings.set(field, role.id);
      await settings.save();

      return interaction.editReply({
        embeds: [new EmbedBuilder()
          .setColor(meta.color)
          .setTitle(`${meta.emoji}  ${meta.label} Role Configured`)
          .setDescription(
            `The **${meta.label}** category is now mapped to <@&${role.id}>.\n` +
            `Staff can now use \`/${category} @user\` to assign or remove this role.` +
            warningNote
          )
          .addFields(
            { name: 'Category', value: `${meta.emoji} ${meta.label}`, inline: true },
            { name: 'Role',     value: `${role.name} (\`${role.id}\`)`, inline: true },
          )
          .setTimestamp()
          .setFooter({ text: 'F.R.I.D.A.Y  •  Role System' })],
      });
    }

    // ── /roleconfig unset ─────────────────────────────────
    if (sub === 'unset') {
      const category = interaction.options.getString('category');
      const meta     = CATEGORY_META[category];
      const field    = `roleGiving.${category}RoleId`;

      const wasSet = Boolean(settings.get(field));
      if (!wasSet) {
        return interaction.editReply({
          embeds: [errorEmbed(`The **${meta.label}** category has no role assigned. Nothing to unset.`)],
        });
      }

      settings.set(field, null);
      await settings.save();

      return interaction.editReply({
        embeds: [simpleEmbed(
          `✅  ${meta.emoji} ${meta.label} Role Cleared`,
          `The **${meta.label}** category has been unlinked. \`/${category} @user\` will now reply with "not configured" until you set it again.`
        )],
      });
    }

    // ── /roleconfig status ────────────────────────────────
    if (sub === 'status') {
      const status = await getConfigStatus(guild.id, guild);

      // Build one field per category so the embed is scannable.
      const fields = Object.entries(status.categories).map(([cat, info]) => ({
        name:   `${info.meta.emoji}  ${info.meta.label}`,
        value:  info.configured
          ? `<@&${info.roleId}> — ${info.roleName}`
          : '❌  Not configured',
        inline: true,
      }));

      const allConfigured = Object.values(status.categories).every(c => c.configured);
      const requiredPos   = status.settings.requiredRolePosition ?? 1;
      const loggingOn     = status.settings.logActions !== false;

      return interaction.editReply({
        embeds: [new EmbedBuilder()
          .setColor(allConfigured ? COLORS.SUCCESS : COLORS.WARNING)
          .setTitle('⚙️  Role System Configuration')
          .setDescription(
            allConfigured
              ? '✅  All categories are configured and ready to use.'
              : '⚠️  Some categories are not yet configured. Use `/roleconfig set <category> @role` to set them up.'
          )
          .addFields(
            ...fields,
            // Separator
            { name: '\u200B', value: '\u200B', inline: false },
            { name: '🔒  Minimum Role Position', value: `**${requiredPos}** — users with a role below this position cannot use role commands.`, inline: false },
            { name: '📋  Mod-Log Entries',        value: loggingOn ? '✅  Enabled — all role changes are logged.' : '❌  Disabled — role changes are silent.', inline: false },
          )
          .setTimestamp()
          .setFooter({ text: 'F.R.I.D.A.Y  •  Role System  •  /roleconfig set to configure' })],
      });
    }

    // ── /roleconfig permission ────────────────────────────
    if (sub === 'permission') {
      const position = interaction.options.getInteger('position');
      settings.set('roleGiving.requiredRolePosition', position);
      await settings.save();

      return interaction.editReply({
        embeds: [simpleEmbed(
          '✅  Permission Threshold Updated',
          `Only members with a role at position **${position}** or higher can now use role-giving commands.\n\n` +
          (position === 0
            ? '⚠️  Position 0 means **all members** can use these commands. Make sure that\'s intentional.'
            : `Tip: \`@everyone\` is always position 0. The lowest custom role in your server is typically position 1.`)
        )],
      });
    }

    // ── /roleconfig logging ───────────────────────────────
    if (sub === 'logging') {
      const enabled = interaction.options.getBoolean('enabled');
      settings.set('roleGiving.logActions', enabled);
      await settings.save();

      return interaction.editReply({
        embeds: [simpleEmbed(
          `✅  Mod-Log ${enabled ? 'Enabled' : 'Disabled'}`,
          enabled
            ? 'All role assignments and removals will now be posted to the configured mod-log channel.'
            : 'Role changes will be silent — no mod-log entries will be created.'
        )],
      });
    }
  },
};

// ── Local embed helpers ───────────────────────────────────────

function simpleEmbed(title, description) {
  return new EmbedBuilder()
    .setColor(COLORS.PRIMARY)
    .setTitle(title)
    .setDescription(description)
    .setTimestamp()
    .setFooter({ text: 'F.R.I.D.A.Y  •  Role System' });
}

function errorEmbed(description) {
  return new EmbedBuilder()
    .setColor(COLORS.DANGER)
    .setTitle('❌  Configuration Error')
    .setDescription(description)
    .setTimestamp()
    .setFooter({ text: 'F.R.I.D.A.Y  •  Role System' });
}