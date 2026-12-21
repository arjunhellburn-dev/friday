const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  ChannelType,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
} = require('discord.js');
const { getGuildBranding } = require('../../services/brandingService');
const { buildV2Card } = require('../../utils/v2ComponentBuilder');
const { successEmbed } = require('../../utils/embedBuilder');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('v2panel')
    .setDescription('🧩 Send a modern Discord Components V2 UI card.')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .setDMPermission(false)
    .addSubcommand(sub =>
      sub
        .setName('send')
        .setDescription('Build and send a Components V2 card to a channel.')
        .addStringOption(opt => opt.setName('title').setDescription('Card heading.').setRequired(true).setMaxLength(150))
        .addStringOption(opt => opt.setName('body').setDescription('Markdown body content.').setRequired(true).setMaxLength(2000))
        .addChannelOption(opt => opt.setName('channel').setDescription('Target channel.').addChannelTypes(ChannelType.GuildText))
        .addStringOption(opt => opt.setName('color').setDescription('Hex accent color (e.g. #5865F2).'))
        .addStringOption(opt => opt.setName('thumbnail').setDescription('Thumbnail image URL.'))
        .addStringOption(opt => opt.setName('banner').setDescription('Banner image URL.'))
        .addStringOption(opt => opt.setName('footer').setDescription('Footer text.').setMaxLength(150))
        .addStringOption(opt => opt.setName('button_label').setDescription('Optional link button label.').setMaxLength(80))
        .addStringOption(opt => opt.setName('button_url').setDescription('Optional link button URL (https://...).'))
    ),

  async execute(interaction) {
    const branding = await getGuildBranding(interaction.guildId);
    const channel = interaction.options.getChannel('channel') || interaction.channel;

    const btnLabel = interaction.options.getString('button_label');
    const btnUrl = interaction.options.getString('button_url');
    const actionRows = [];

    if (btnLabel && btnUrl && /^https?:\/\//i.test(btnUrl)) {
      actionRows.push(
        new ActionRowBuilder().addComponents(
          new ButtonBuilder().setLabel(btnLabel).setURL(btnUrl).setStyle(ButtonStyle.Link)
        )
      );
    }

    const payload = buildV2Card({
      accentColor: interaction.options.getString('color') || branding.accentColor,
      title: interaction.options.getString('title'),
      body: interaction.options.getString('body'),
      thumbnailUrl: interaction.options.getString('thumbnail') || branding.logoUrl,
      bannerUrl: interaction.options.getString('banner') || branding.bannerUrl,
      footerText: interaction.options.getString('footer') || branding.footerText,
      actionRows,
    });

    await channel.send(payload);
    return interaction.reply({
      embeds: [successEmbed('V2 Panel Sent', `Components V2 card posted in ${channel}.`)],
      ephemeral: true,
    });
  },
};
