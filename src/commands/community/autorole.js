const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const GuildSettings = require('../../models/GuildSettings');
const { getGuildLimits, buildUpgradePayload } = require('../../services/premiumService');
const config = require('../../config');
const { successEmbed, infoEmbed } = require('../../utils/embedBuilder');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('autorole')
    .setDescription('🤖 Configure automatic roles assigned when new members join.')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)
    .setDMPermission(false)
    .addSubcommand(sub =>
      sub
        .setName('add')
        .setDescription('Add a role to auto-assign on join.')
        .addRoleOption(opt => opt.setName('role').setDescription('Role to auto-assign.').setRequired(true))
        .addStringOption(opt =>
          opt
            .setName('target')
            .setDescription('Apply to humans or bots (default: humans).')
            .addChoices({ name: 'Humans', value: 'human' }, { name: 'Bots', value: 'bot' })
        )
    )
    .addSubcommand(sub =>
      sub
        .setName('remove')
        .setDescription('Remove a role from auto-assign.')
        .addRoleOption(opt => opt.setName('role').setDescription('Role to remove.').setRequired(true))
        .addStringOption(opt =>
          opt
            .setName('target')
            .setDescription('Target list (default: humans).')
            .addChoices({ name: 'Humans', value: 'human' }, { name: 'Bots', value: 'bot' })
        )
    )
    .addSubcommand(sub =>
      sub
        .setName('toggle')
        .setDescription('Enable or disable auto-role.')
        .addBooleanOption(opt => opt.setName('enabled').setDescription('Enable auto-role?').setRequired(true))
    )
    .addSubcommand(sub => sub.setName('list').setDescription('Show current auto-role configuration.')),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    const gs = await GuildSettings.forGuild(interaction.guildId);

    if (sub === 'add') {
      const role = interaction.options.getRole('role');
      const target = interaction.options.getString('target') || 'human';
      if (config.premiumCmds?.unlimitedRolePanels) {
        const limits = await getGuildLimits(interaction.guildId);
        const total = (gs.autoRole?.humanRoleIds?.length || 0) + (gs.autoRole?.botRoleIds?.length || 0);
        if (target === 'bot' && !limits.isPremium) {
          return interaction.reply(buildUpgradePayload('Bot Auto-Roles'));
        }
        if (total >= limits.maxAutoRoles) {
          return interaction.reply(buildUpgradePayload(`More than ${limits.maxAutoRoles} Auto-Role`));
        }
      }
      const field = target === 'bot' ? 'autoRole.botRoleIds' : 'autoRole.humanRoleIds';

      await GuildSettings.updateOne(
        { guildId: interaction.guildId },
        { $addToSet: { [field]: role.id }, $set: { 'autoRole.enabled': true } }
      );

      return interaction.reply({
        embeds: [successEmbed('Auto-Role Added', `${role} will be automatically assigned to new **${target}s**.`)],
        ephemeral: true,
      });
    }

    if (sub === 'remove') {
      const role = interaction.options.getRole('role');
      const target = interaction.options.getString('target') || 'human';
      const field = target === 'bot' ? 'autoRole.botRoleIds' : 'autoRole.humanRoleIds';

      await GuildSettings.updateOne(
        { guildId: interaction.guildId },
        { $pull: { [field]: role.id } }
      );

      return interaction.reply({
        embeds: [successEmbed('Auto-Role Removed', `Removed ${role} from **${target}** auto-roles.`)],
        ephemeral: true,
      });
    }

    if (sub === 'toggle') {
      const enabled = interaction.options.getBoolean('enabled');
      await GuildSettings.updateOne({ guildId: interaction.guildId }, { $set: { 'autoRole.enabled': enabled } });
      return interaction.reply({
        embeds: [successEmbed('Auto-Role Updated', `Auto-Role is now **${enabled ? 'Enabled' : 'Disabled'}**.`)],
        ephemeral: true,
      });
    }

    const humans = (gs.autoRole?.humanRoleIds || []).map(id => `<@&${id}>`).join(', ') || 'None';
    const bots = (gs.autoRole?.botRoleIds || []).map(id => `<@&${id}>`).join(', ') || 'None';

    return interaction.reply({
      embeds: [
        infoEmbed(
          'Auto-Role Configuration',
          `**Status:** ${gs.autoRole?.enabled ? '🟢 Enabled' : '🔴 Disabled'}\n**Human Roles:** ${humans}\n**Bot Roles:** ${bots}`
        ),
      ],
      ephemeral: true,
    });
  },
};
