const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { buildV2Card } = require('../../utils/v2ComponentBuilder');
const { COLORS } = require('../../utils/embedBuilder');

const TARGET_CHOICES = [
  { name: 'All Members (Humans + Bots)', value: 'all' },
  { name: 'Humans Only', value: 'humans' },
  { name: 'Bots Only', value: 'bots' },
];

const ACTION_CHOICES = [
  { name: 'Add Role', value: 'add' },
  { name: 'Remove Role', value: 'remove' },
];

function validateRoleHierarchy(interaction, role) {
  const guild = interaction.guild;
  const botMember = guild.members.me;

  if (role.managed || role.id === guild.id) {
    return 'That role is managed by an integration or is `@everyone` and cannot be assigned manually.';
  }
  if (!botMember?.permissions.has(PermissionFlagsBits.ManageRoles)) {
    return 'I am missing the `Manage Roles` permission.';
  }
  if (botMember.roles.highest.position <= role.position) {
    return `My highest role must be above ${role} to manage it.`;
  }
  if (
    guild.ownerId !== interaction.user.id &&
    interaction.member.roles.highest.position <= role.position
  ) {
    return `Your highest role must be above ${role} to manage it.`;
  }
  return null;
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('role')
    .setDescription('🏷️ Add or remove a role for a user, all members, humans, or bots.')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)
    .setDMPermission(false)
    .addSubcommand(sub =>
      sub
        .setName('all')
        .setDescription('Add or remove a role for all members, humans only, or bots only.')
        .addRoleOption(opt => opt.setName('role').setDescription('Role to add or remove.').setRequired(true))
        .addStringOption(opt =>
          opt
            .setName('target')
            .setDescription('Who to apply the role to (default: All Members).')
            .addChoices(...TARGET_CHOICES)
        )
        .addStringOption(opt =>
          opt
            .setName('action')
            .setDescription('Add or remove the role (default: Add Role).')
            .addChoices(...ACTION_CHOICES)
        )
    )
    .addSubcommand(sub =>
      sub
        .setName('user')
        .setDescription('Add, remove, or toggle a role on a specific member.')
        .addUserOption(opt => opt.setName('user').setDescription('Target member.').setRequired(true))
        .addRoleOption(opt => opt.setName('role').setDescription('Role to assign or remove.').setRequired(true))
        .addStringOption(opt =>
          opt
            .setName('action')
            .setDescription('Add or remove (omit to toggle).')
            .addChoices(...ACTION_CHOICES)
        )
    ),

  async execute(interaction) {
    const guild = interaction.guild;
    if (!guild) {
      return interaction.reply(buildV2Card({
        accentColor: COLORS.DANGER,
        title: '❌ Server Required',
        body: 'This command can only be used inside a server.',
        ephemeral: true,
      }));
    }

    const sub = interaction.options.getSubcommand();
    const role = interaction.options.getRole('role', true);

    const hierarchyError = validateRoleHierarchy(interaction, role);
    if (hierarchyError) {
      return interaction.reply(buildV2Card({
        accentColor: COLORS.DANGER,
        title: '❌ Cannot Manage Role',
        body: hierarchyError,
        ephemeral: true,
      }));
    }

    if (sub === 'user') {
      const targetUser = interaction.options.getUser('user', true);
      const action = interaction.options.getString('action');
      const targetMember = await guild.members.fetch(targetUser.id).catch(() => null);

      if (!targetMember) {
        return interaction.reply(buildV2Card({
          accentColor: COLORS.DANGER,
          title: '❌ Member Not Found',
          body: `<@${targetUser.id}> is not in this server.`,
          ephemeral: true,
        }));
      }

      const hasRole = targetMember.roles.cache.has(role.id);
      const shouldAdd = action ? action === 'add' : !hasRole;

      if (shouldAdd && hasRole) {
        return interaction.reply(buildV2Card({
          accentColor: COLORS.WARNING,
          title: 'ℹ️ Already Has Role',
          body: `${targetMember} already has ${role}.`,
          ephemeral: true,
        }));
      }
      if (!shouldAdd && !hasRole) {
        return interaction.reply(buildV2Card({
          accentColor: COLORS.WARNING,
          title: 'ℹ️ Missing Role',
          body: `${targetMember} does not have ${role}.`,
          ephemeral: true,
        }));
      }

      if (shouldAdd) {
        await targetMember.roles.add(role, `Added by ${interaction.user.tag} via /role user`);
      } else {
        await targetMember.roles.remove(role, `Removed by ${interaction.user.tag} via /role user`);
      }

      return interaction.reply(buildV2Card({
        accentColor: shouldAdd ? COLORS.SUCCESS : COLORS.DARK,
        title: shouldAdd ? '✅ Role Added' : '➖ Role Removed',
        body: `${shouldAdd ? 'Added' : 'Removed'} ${role} ${shouldAdd ? 'to' : 'from'} ${targetMember}.`,
        footerText: `${guild.name}  •  Role Manager`,
      }));
    }

    // /role all
    await interaction.deferReply();
    const target = interaction.options.getString('target') || 'all';
    const action = interaction.options.getString('action') || 'add';
    const isAdd = action === 'add';

    const members = await guild.members.fetch();
    const filtered = members.filter(m => {
      if (target === 'humans') return !m.user.bot;
      if (target === 'bots') return m.user.bot;
      return true;
    });

    const toUpdate = filtered.filter(m => (isAdd ? !m.roles.cache.has(role.id) : m.roles.cache.has(role.id)));
    const skipped = filtered.size - toUpdate.size;

    const targetLabel = TARGET_CHOICES.find(c => c.value === target)?.name || 'All Members';
    await interaction.editReply(buildV2Card({
      accentColor: COLORS.PRIMARY,
      title: '⏳ Updating Roles...',
      body: `**Action:** ${isAdd ? 'Adding' : 'Removing'} ${role}\n**Target:** ${targetLabel}\n**Members to update:** ${toUpdate.size} (${skipped} already up-to-date)`,
      footerText: `${guild.name}  •  Role Manager`,
    }));

    let updated = 0;
    let failed = 0;
    const reason = `Mass role ${action} (${target}) by ${interaction.user.tag}`;

    for (const [, m] of toUpdate) {
      try {
        if (isAdd) await m.roles.add(role, reason);
        else await m.roles.remove(role, reason);
        updated += 1;
      } catch {
        failed += 1;
      }
    }

    return interaction.editReply(buildV2Card({
      accentColor: failed > 0 ? COLORS.WARNING : COLORS.SUCCESS,
      title: `✅ Mass Role ${isAdd ? 'Added' : 'Removed'}`,
      body: [
        `**Role:** ${role}`,
        `**Target:** ${targetLabel}`,
        `**Updated:** ${updated}`,
        `**Skipped (already ${isAdd ? 'had' : 'lacked'} role):** ${skipped}`,
        failed > 0 ? `**Failed:** ${failed}` : null,
      ].filter(Boolean).join('\n'),
      footerText: `${guild.name}  •  Role Manager`,
    }));
  },
};
