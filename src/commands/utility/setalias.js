const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const GuildSettings = require('../../models/GuildSettings');
const { requirePremium } = require('../../services/premiumService');
const { successEmbed, errorEmbed, infoEmbed } = require('../../utils/embedBuilder');

const TARGET_COMMANDS = ['ping', 'help', 'prefix', 'stats', 'serverinfo', 'userinfo', 'clear'];

module.exports = {
  data: new SlashCommandBuilder()
    .setName('setalias')
    .setDescription('🔀 Create or manage custom per-server aliases for prefix commands.')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .setDMPermission(false)
    .addSubcommand(sub =>
      sub
        .setName('add')
        .setDescription('Create a custom alias for a built-in prefix command.')
        .addStringOption(opt => opt.setName('alias').setDescription('Alias name (e.g. "p", "sinfo").').setRequired(true).setMaxLength(20))
        .addStringOption(opt =>
          opt
            .setName('command')
            .setDescription('Target prefix command.')
            .setRequired(true)
            .addChoices(...TARGET_COMMANDS.map(c => ({ name: c, value: c })))
        )
    )
    .addSubcommand(sub =>
      sub
        .setName('remove')
        .setDescription('Remove an existing alias.')
        .addStringOption(opt => opt.setName('alias').setDescription('Alias name to remove.').setRequired(true))
    )
    .addSubcommand(sub => sub.setName('list').setDescription('List all custom command aliases in this server.')),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    const gs = await GuildSettings.forGuild(interaction.guildId);

    if (sub === 'add') {
      if (!(await requirePremium(interaction, 'customPrefix', 'Custom Command Aliases'))) return;
      const alias = interaction.options.getString('alias').toLowerCase().trim();
      const target = interaction.options.getString('command');
      if (/\s/.test(alias)) {
        return interaction.reply({ embeds: [errorEmbed('Invalid Alias', 'Alias cannot contain spaces.')], ephemeral: true });
      }
      await GuildSettings.updateOne(
        { guildId: interaction.guildId },
        { $set: { [`commandAliases.${alias}`]: target } }
      );
      return interaction.reply({
        embeds: [successEmbed('Alias Set', `\`${alias}\` now maps to \`${target}\`.`)],
        ephemeral: true,
      });
    }

    if (sub === 'remove') {
      const alias = interaction.options.getString('alias').toLowerCase().trim();
      await GuildSettings.updateOne(
        { guildId: interaction.guildId },
        { $unset: { [`commandAliases.${alias}`]: '' } }
      );
      return interaction.reply({
        embeds: [successEmbed('Alias Removed', `Removed alias \`${alias}\`.`)],
        ephemeral: true,
      });
    }

    const entries = gs.commandAliases ? [...gs.commandAliases.entries()] : [];
    const text = entries.map(([a, t]) => `• \`${a}\` → \`${t}\``).join('\n') || 'No custom aliases configured.';
    return interaction.reply({ embeds: [infoEmbed('Custom Command Aliases', text)], ephemeral: true });
  },
};
