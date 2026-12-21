const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const ms = require('ms');
const TempRole = require('../../models/TempRole');
const { successEmbed, errorEmbed, infoEmbed, formatDuration } = require('../../utils/embedBuilder');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('temprole')
    .setDescription('⏳ Assign and manage temporary roles with automatic expiration.')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)
    .setDMPermission(false)
    .addSubcommand(sub =>
      sub
        .setName('assign')
        .setDescription('Assign a role to a member for a limited duration.')
        .addUserOption(opt => opt.setName('user').setDescription('Target member.').setRequired(true))
        .addRoleOption(opt => opt.setName('role').setDescription('Role to assign.').setRequired(true))
        .addStringOption(opt => opt.setName('duration').setDescription('Duration (e.g. 30m, 2h, 7d).').setRequired(true))
        .addStringOption(opt => opt.setName('reason').setDescription('Reason for assignment.').setRequired(false).setMaxLength(200))
    )
    .addSubcommand(sub =>
      sub
        .setName('revoke')
        .setDescription('Remove an active temporary role early.')
        .addUserOption(opt => opt.setName('user').setDescription('Target member.').setRequired(true))
        .addRoleOption(opt => opt.setName('role').setDescription('Role to revoke.').setRequired(true))
    )
    .addSubcommand(sub =>
      sub
        .setName('list')
        .setDescription('List active temporary roles in this server.')
    ),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();

    if (sub === 'assign') {
      const user = interaction.options.getUser('user');
      const role = interaction.options.getRole('role');
      const rawDuration = interaction.options.getString('duration');
      const reason = interaction.options.getString('reason') || 'Temporary role assignment';

      const durationMs = ms(rawDuration);
      if (!durationMs || durationMs < 10_000) {
        return interaction.reply({
          embeds: [errorEmbed('Invalid Duration', 'Provide a valid duration of at least `10s` (e.g. `30m`, `2h`, `7d`).')],
          ephemeral: true,
        });
      }

      const member = await interaction.guild.members.fetch(user.id).catch(() => null);
      if (!member) {
        return interaction.reply({ embeds: [errorEmbed('Not Found', 'Member is not in this server.')], ephemeral: true });
      }

      const botMember = interaction.guild.members.me;
      if (!botMember || role.position >= botMember.roles.highest.position) {
        return interaction.reply({
          embeds: [errorEmbed('Hierarchy Error', `I cannot assign ${role} because it is above or equal to my highest role.`)],
          ephemeral: true,
        });
      }

      await member.roles.add(role, `TempRole by ${interaction.user.tag}: ${reason}`);
      const expiresAt = new Date(Date.now() + durationMs);

      await TempRole.create({
        guildId: interaction.guildId,
        userId: user.id,
        roleId: role.id,
        moderatorId: interaction.user.id,
        reason,
        expiresAt,
      });

      return interaction.reply({
        embeds: [
          successEmbed(
            'Temporary Role Assigned',
            `${user} received ${role} for **${formatDuration(durationMs)}**.\nExpires <t:${Math.floor(expiresAt.getTime() / 1000)}:R>.`
          ),
        ],
      });
    }

    if (sub === 'revoke') {
      const user = interaction.options.getUser('user');
      const role = interaction.options.getRole('role');

      await TempRole.updateMany(
        { guildId: interaction.guildId, userId: user.id, roleId: role.id, active: true },
        { $set: { active: false } }
      );

      const member = await interaction.guild.members.fetch(user.id).catch(() => null);
      if (member?.roles.cache.has(role.id)) {
        await member.roles.remove(role, `TempRole revoked by ${interaction.user.tag}`).catch(() => {});
      }

      return interaction.reply({
        embeds: [successEmbed('Temporary Role Revoked', `Removed ${role} from ${user}.`)],
      });
    }

    if (sub === 'list') {
      const active = await TempRole.find({ guildId: interaction.guildId, active: true }).sort({ expiresAt: 1 }).limit(20).lean();
      if (!active.length) {
        return interaction.reply({ embeds: [infoEmbed('Temporary Roles', 'No active temporary roles.')], ephemeral: true });
      }
      const lines = active.map(
        t => `• <@${t.userId}> — <@&${t.roleId}> • expires <t:${Math.floor(new Date(t.expiresAt).getTime() / 1000)}:R>`
      );
      return interaction.reply({ embeds: [infoEmbed('Active Temporary Roles', lines.join('\n'))], ephemeral: true });
    }
  },
};
