const { SlashCommandBuilder, EmbedBuilder, ChannelType } = require('discord.js');
const { getGuildBranding } = require('../../services/brandingService');
const { parseAccentColor } = require('../../utils/v2ComponentBuilder');
const { errorEmbed } = require('../../utils/embedBuilder');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('server')
    .setDescription('🏰 View server information, icon/avatar, or banner.')
    .setDMPermission(false)
    .addSubcommand(sub => sub.setName('info').setDescription('Show detailed server statistics.'))
    .addSubcommand(sub => sub.setName('avatar').setDescription('Display the server icon in full resolution.'))
    .addSubcommand(sub => sub.setName('banner').setDescription('Display the server banner image.')),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    const g = await interaction.guild.fetch().catch(() => interaction.guild);
    const branding = await getGuildBranding(g.id);
    const color = parseAccentColor(branding.accentColor);

    if (sub === 'avatar') {
      const icon = g.iconURL({ size: 1024 });
      if (!icon) return interaction.reply({ embeds: [errorEmbed('No Icon', 'This server does not have a server icon.')], ephemeral: true });
      const embed = new EmbedBuilder().setColor(color).setTitle(`🖼️  ${g.name} — Server Icon`).setImage(icon);
      return interaction.reply({ embeds: [embed] });
    }

    if (sub === 'banner') {
      const banner = g.bannerURL({ size: 1024 }) || branding.bannerUrl;
      if (!banner) return interaction.reply({ embeds: [errorEmbed('No Banner', 'This server does not have a server banner.')], ephemeral: true });
      const embed = new EmbedBuilder().setColor(color).setTitle(`🎨  ${g.name} — Server Banner`).setImage(banner);
      return interaction.reply({ embeds: [embed] });
    }

    const textCount = g.channels.cache.filter(c => c.type === ChannelType.GuildText).size;
    const voiceCount = g.channels.cache.filter(c => c.type === ChannelType.GuildVoice).size;
    const createdTs = Math.floor(g.createdTimestamp / 1000);

    const embed = new EmbedBuilder()
      .setColor(color)
      .setTitle(`🏰  ${g.name}`)
      .setThumbnail(g.iconURL({ size: 256 }) || branding.logoUrl || null)
      .addFields(
        { name: '🆔 Server ID', value: `\`${g.id}\``, inline: true },
        { name: '👑 Owner', value: `<@${g.ownerId}>`, inline: true },
        { name: '📅 Created', value: `<t:${createdTs}:R>`, inline: true },
        { name: '👥 Members', value: `**${g.memberCount}**`, inline: true },
        { name: '💬 Channels', value: `${textCount} text • ${voiceCount} voice`, inline: true },
        { name: '🎭 Roles / Emojis', value: `${g.roles.cache.size} roles • ${g.emojis?.cache?.size ?? 0} emojis`, inline: true },
        { name: '🚀 Boost Level', value: `Tier ${g.premiumTier} (${g.premiumSubscriptionCount ?? 0} boosts)`, inline: true }
      )
      .setFooter({ text: branding.footerText || 'F.R.I.D.A.Y' })
      .setTimestamp();

    const banner = g.bannerURL({ size: 1024 }) || branding.bannerUrl;
    if (banner) embed.setImage(banner);

    return interaction.reply({ embeds: [embed] });
  },
};
