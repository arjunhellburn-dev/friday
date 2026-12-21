const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { DEFAULT_PREFIX, getPrefix, setPrefix } = require('../../services/prefixService');
const { requirePremium } = require('../../services/premiumService');
const { successEmbed, errorEmbed, infoEmbed } = require('../../utils/embedBuilder');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('prefix')
    .setDescription('⌨️ View or customize the bot text command prefix for this server.')
    .setDMPermission(false)
    .addSubcommand(sub => sub.setName('view').setDescription('Show the current server prefix.'))
    .addSubcommand(sub =>
      sub
        .setName('set')
        .setDescription('Set a custom prefix (Manage Server required).')
        .addStringOption(opt =>
          opt.setName('new_prefix').setDescription('New prefix (1-5 characters, no spaces).').setRequired(true).setMinLength(1).setMaxLength(5)
        )
    )
    .addSubcommand(sub =>
      sub.setName('reset').setDescription(`Reset the prefix back to default (${DEFAULT_PREFIX}).`)
    ),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();

    if (sub === 'view') {
      const current = await getPrefix(interaction.guildId);
      return interaction.reply({
        embeds: [infoEmbed('Server Prefix', `The current prefix in **${interaction.guild.name}** is \`${current}\`.`)],
      });
    }

    if (!interaction.member.permissions.has(PermissionFlagsBits.ManageGuild)) {
      return interaction.reply({
        embeds: [errorEmbed('Permission Denied', 'You need `Manage Server` permission to change the prefix.')],
        ephemeral: true,
      });
    }

    if (sub === 'reset') {
      await setPrefix(interaction.guildId, DEFAULT_PREFIX);
      return interaction.reply({
        embeds: [successEmbed('Prefix Reset', `Server prefix reset to \`${DEFAULT_PREFIX}\`.`)],
      });
    }

    if (!(await requirePremium(interaction, 'customPrefix', 'Custom Server Prefix'))) return;

    const raw = interaction.options.getString('new_prefix').trim();
    if (!raw || /\s/.test(raw)) {
      return interaction.reply({
        embeds: [errorEmbed('Invalid Prefix', 'Prefix cannot contain spaces.')],
        ephemeral: true,
      });
    }

    await setPrefix(interaction.guildId, raw);
    return interaction.reply({
      embeds: [successEmbed('Prefix Updated', `Server prefix is now \`${raw}\`. Try \`${raw}help\`!`)],
    });
  },
};
