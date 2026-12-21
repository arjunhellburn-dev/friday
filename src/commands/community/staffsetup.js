const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const GuildSettings = require('../../models/GuildSettings');
const { provisionStaffRoles, provisionStaffChannels } = require('../../services/staffService');
const { successEmbed, errorEmbed, infoEmbed } = require('../../utils/embedBuilder');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('staffsetup')
    .setDescription('🛡️ Auto-create all staff roles and private staff channels for your community server.')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .setDMPermission(false)
    .addSubcommand(sub => sub.setName('all').setDescription('Create all 6 staff roles AND the private Staff Area channels in one click.'))
    .addSubcommand(sub => sub.setName('roles').setDescription('Create the 6 hierarchical staff roles only.'))
    .addSubcommand(sub => sub.setName('channels').setDescription('Create the private Staff Area category & channels only.'))
    .addSubcommand(sub => sub.setName('status').setDescription('View configured staff roles and channels.')),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    const me = interaction.guild.members.me;

    if (sub !== 'status') {
      if (!me?.permissions.has([PermissionFlagsBits.ManageRoles, PermissionFlagsBits.ManageChannels])) {
        return interaction.reply({
          embeds: [errorEmbed('Missing Bot Permissions', 'I need **Manage Roles** and **Manage Channels** permissions to provision staff roles and channels.')],
          ephemeral: true,
        });
      }
    }

    if (sub === 'all') {
      await interaction.deferReply({ ephemeral: true });
      const roles = await provisionStaffRoles(interaction.guild);
      const { category, channels } = await provisionStaffChannels(interaction.guild);

      const roleLines = [...roles].sort((a, b) => b.level - a.level).map(r => `• <@&${r.roleId}>`).join('\n');
      const chLines = Object.values(channels).map(c => `• <#${c.id}>`).join('\n');

      return interaction.editReply({
        embeds: [
          successEmbed(
            '🛡️ Staff Infrastructure Created',
            `**Staff Roles (${roles.length}):**\n${roleLines}\n\n` +
            `**Private Staff Category:** ${category.name}\n${chLines}\n\n` +
            `✅ Automatically linked \`#mod-logs\` and \`#ticket-logs\`!`
          ),
        ],
      });
    }

    if (sub === 'roles') {
      await interaction.deferReply({ ephemeral: true });
      const roles = await provisionStaffRoles(interaction.guild);
      const roleLines = [...roles].sort((a, b) => b.level - a.level).map(r => `• <@&${r.roleId}>`).join('\n');
      return interaction.editReply({
        embeds: [successEmbed('Staff Roles Provisioned', roleLines)],
      });
    }

    if (sub === 'channels') {
      await interaction.deferReply({ ephemeral: true });
      const { category, channels } = await provisionStaffChannels(interaction.guild);
      const chLines = Object.values(channels).map(c => `• <#${c.id}>`).join('\n');
      return interaction.editReply({
        embeds: [successEmbed('Staff Channels Provisioned', `**Category:** ${category.name}\n${chLines}`)],
      });
    }

    const gs = await GuildSettings.forGuild(interaction.guildId);
    const sm = gs.staffManagement || {};
    const rolesText = (sm.roles || [])
      .sort((a, b) => b.level - a.level)
      .map(r => `• **Lvl ${r.level}** — <@&${r.roleId}>`)
      .join('\n') || 'Not configured. Run `/staffsetup all`.';

    return interaction.reply({
      embeds: [
        infoEmbed(
          '🛡️ Staff Management Status',
          `**Enabled:** ${sm.enabled ? '🟢 Yes' : '🔴 No'}\n` +
          `**Staff Log Channel:** ${sm.logChannelId ? `<#${sm.logChannelId}>` : 'Not set'}\n\n` +
          `**Configured Staff Roles:**\n${rolesText}`
        ),
      ],
      ephemeral: true,
    });
  },
};
