const { SlashCommandBuilder, PermissionFlagsBits, ChannelType } = require('discord.js');
const GuildSettings = require('../../models/GuildSettings');
const { getChatChannel, setChatChannelCache } = require('../../services/chatBotService');
const { successEmbed, infoEmbed } = require('../../utils/embedBuilder');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('setchatchannel')
    .setDescription('🤖 Set a channel where F.R.I.D.A.Y responds conversationally to messages.')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .setDMPermission(false)
    .addSubcommand(sub =>
      sub
        .setName('set')
        .setDescription('Set the chatbot channel.')
        .addChannelOption(opt =>
          opt.setName('channel').setDescription('Text channel for F.R.I.D.A.Y chat.').addChannelTypes(ChannelType.GuildText).setRequired(true)
        )
    )
    .addSubcommand(sub => sub.setName('disable').setDescription('Disable the chatbot channel.'))
    .addSubcommand(sub => sub.setName('status').setDescription('View the current chatbot channel.')),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();

    if (sub === 'set') {
      const ch = interaction.options.getChannel('channel');
      await GuildSettings.findOneAndUpdate(
        { guildId: interaction.guildId },
        { $set: { chatChannelId: ch.id } },
        { upsert: true }
      );
      setChatChannelCache(interaction.guildId, ch.id);
      return interaction.reply({
        embeds: [successEmbed('Chat Channel Set', `F.R.I.D.A.Y will now chat in ${ch}.`)],
        ephemeral: true,
      });
    }

    if (sub === 'disable') {
      await GuildSettings.findOneAndUpdate(
        { guildId: interaction.guildId },
        { $set: { chatChannelId: null } },
        { upsert: true }
      );
      setChatChannelCache(interaction.guildId, null);
      return interaction.reply({
        embeds: [successEmbed('Chat Channel Disabled', 'Conversational chat channel is now disabled.')],
        ephemeral: true,
      });
    }

    const current = await getChatChannel(interaction.guildId);
    return interaction.reply({
      embeds: [infoEmbed('Chat Channel Status', current ? `Active channel: <#${current}>` : 'Not configured.')],
      ephemeral: true,
    });
  },
};
