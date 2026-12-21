const { SlashCommandBuilder, PermissionFlagsBits, ChannelType } = require('discord.js');
const GuildSettings = require('../../models/GuildSettings');
const { requirePremium } = require('../../services/premiumService');
const { successEmbed, infoEmbed } = require('../../utils/embedBuilder');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('skipprefix')
    .setDescription('⏩ Mark channels where the bot prefix is implied (no prefix needed).')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .setDMPermission(false)
    .addSubcommand(sub =>
      sub
        .setName('add')
        .setDescription('Allow prefix commands without typing the prefix in a channel.')
        .addChannelOption(opt =>
          opt.setName('channel').setDescription('Target text channel.').addChannelTypes(ChannelType.GuildText).setRequired(true)
        )
    )
    .addSubcommand(sub =>
      sub
        .setName('remove')
        .setDescription('Remove a channel from skip-prefix mode.')
        .addChannelOption(opt =>
          opt.setName('channel').setDescription('Target text channel.').addChannelTypes(ChannelType.GuildText).setRequired(true)
        )
    )
    .addSubcommand(sub => sub.setName('list').setDescription('List channels with skip-prefix enabled.')),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    const gs = await GuildSettings.forGuild(interaction.guildId);

    if (sub === 'add') {
      if (!(await requirePremium(interaction, 'customPrefix', 'Skip-Prefix Channels'))) return;
      const ch = interaction.options.getChannel('channel');
      await GuildSettings.updateOne({ guildId: interaction.guildId }, { $addToSet: { skipPrefixChannels: ch.id } });
      return interaction.reply({
        embeds: [successEmbed('Skip-Prefix Added', `Users can now run prefix commands in ${ch} without typing the prefix.`)],
        ephemeral: true,
      });
    }

    if (sub === 'remove') {
      const ch = interaction.options.getChannel('channel');
      await GuildSettings.updateOne({ guildId: interaction.guildId }, { $pull: { skipPrefixChannels: ch.id } });
      return interaction.reply({
        embeds: [successEmbed('Skip-Prefix Removed', `Removed ${ch} from skip-prefix channels.`)],
        ephemeral: true,
      });
    }

    const list = (gs.skipPrefixChannels || []).map(id => `<#${id}>`).join(', ') || 'None';
    return interaction.reply({
      embeds: [infoEmbed('Skip-Prefix Channels', list)],
      ephemeral: true,
    });
  },
};
