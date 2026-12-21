const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { getGuildBranding, updateGuildBranding, DEFAULT_BRANDING } = require('../../services/brandingService');
const { buildV2Card } = require('../../utils/v2ComponentBuilder');
const { requireDeveloper } = require('../../utils/devHelper');
const { requirePremium } = require('../../services/premiumService');
const { successEmbed, errorEmbed } = require('../../utils/embedBuilder');

function resolveImageUrl(interaction) {
  const attachment = interaction.options.getAttachment('file');
  const url = interaction.options.getString('url');
  return attachment?.url || url || null;
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('branding')
    .setDescription('🎨 Customize server logo, banner, accent color, and bot profile.')
    .setDMPermission(false)
    .addSubcommand(sub =>
      sub
        .setName('logo')
        .setDescription('Set custom server logo URL/image used in F.R.I.D.A.Y embeds & V2 cards.')
        .addStringOption(opt => opt.setName('url').setDescription('Image URL.'))
        .addAttachmentOption(opt => opt.setName('file').setDescription('Or upload an image file.'))
    )
    .addSubcommand(sub =>
      sub
        .setName('banner')
        .setDescription('Set custom server banner URL/image used in F.R.I.D.A.Y embeds & V2 cards.')
        .addStringOption(opt => opt.setName('url').setDescription('Image URL.'))
        .addAttachmentOption(opt => opt.setName('file').setDescription('Or upload an image file.'))
    )
    .addSubcommand(sub =>
      sub
        .setName('color')
        .setDescription('Set default accent hex color for this server.')
        .addStringOption(opt => opt.setName('hex').setDescription('Hex color (e.g. #5865F2).').setRequired(true))
    )
    .addSubcommand(sub =>
      sub
        .setName('footer')
        .setDescription('Set custom footer text for this server.')
        .addStringOption(opt => opt.setName('text').setDescription('Footer text.').setRequired(true).setMaxLength(120))
    )
    .addSubcommand(sub => sub.setName('view').setDescription('Preview current server branding.'))
    .addSubcommand(sub => sub.setName('reset').setDescription('Reset server branding to defaults.'))
    .addSubcommand(sub =>
      sub
        .setName('bot-avatar')
        .setDescription('Set the bot global Discord avatar (Developer only).')
        .addStringOption(opt => opt.setName('url').setDescription('Image URL.'))
        .addAttachmentOption(opt => opt.setName('file').setDescription('Or upload an image file.'))
    )
    .addSubcommand(sub =>
      sub
        .setName('bot-banner')
        .setDescription('Set the bot global Discord banner (Developer only).')
        .addStringOption(opt => opt.setName('url').setDescription('Image URL.'))
        .addAttachmentOption(opt => opt.setName('file').setDescription('Or upload an image file.'))
    ),

  async execute(interaction, client) {
    const sub = interaction.options.getSubcommand();

    // Developer-only global profile updates
    if (sub === 'bot-avatar' || sub === 'bot-banner') {
      if (!(await requireDeveloper(interaction, client))) return;
      const imageUrl = resolveImageUrl(interaction);
      if (!imageUrl) {
        return interaction.reply({ embeds: [errorEmbed('Missing Image', 'Provide either an image `url` or `file` attachment.')], ephemeral: true });
      }
      await interaction.deferReply({ ephemeral: true });
      try {
        if (sub === 'bot-avatar') {
          await client.user.setAvatar(imageUrl);
          return interaction.editReply({ embeds: [successEmbed('Bot Avatar Updated', 'Global bot avatar has been updated.')] });
        }
        await client.user.setBanner(imageUrl);
        return interaction.editReply({ embeds: [successEmbed('Bot Banner Updated', 'Global bot banner has been updated.')] });
      } catch (err) {
        return interaction.editReply({ embeds: [errorEmbed('Update Failed', `\`${err.message}\``)] });
      }
    }

    if (sub === 'view') {
      const b = await getGuildBranding(interaction.guildId);
      const payload = buildV2Card({
        accentColor: b.accentColor,
        title: `${interaction.guild.name} — Branding Preview`,
        body: `**Accent Color:** \`${b.accentColor}\`\n**Footer:** ${b.footerText}\n**Logo:** ${b.logoUrl ? 'Configured' : 'Default'}\n**Banner:** ${b.bannerUrl ? 'Configured' : 'None'}`,
        thumbnailUrl: b.logoUrl || interaction.guild.iconURL({ size: 256 }),
        bannerUrl: b.bannerUrl,
        footerText: b.footerText,
      });
      return interaction.reply(payload);
    }

    if (!interaction.member.permissions.has(PermissionFlagsBits.ManageGuild)) {
      return interaction.reply({ embeds: [errorEmbed('Permission Denied', 'You need `Manage Server` permission.')], ephemeral: true });
    }

    if (sub !== 'reset' && !(await requirePremium(interaction, 'customBranding', 'Custom Server Branding'))) return;

    if (sub === 'reset') {
      await updateGuildBranding(interaction.guildId, DEFAULT_BRANDING);
      return interaction.reply({ embeds: [successEmbed('Branding Reset', 'Server branding has been reset to defaults.')], ephemeral: true });
    }

    if (sub === 'logo' || sub === 'banner') {
      const imageUrl = resolveImageUrl(interaction);
      if (!imageUrl || !/^https?:\/\//i.test(imageUrl)) {
        return interaction.reply({ embeds: [errorEmbed('Invalid Image', 'Provide a valid `https://` image URL or file attachment.')], ephemeral: true });
      }
      const field = sub === 'logo' ? 'logoUrl' : 'bannerUrl';
      await updateGuildBranding(interaction.guildId, { [field]: imageUrl });
      return interaction.reply({
        embeds: [successEmbed(`Server ${sub === 'logo' ? 'Logo' : 'Banner'} Updated`, `Saved new ${sub} image for **${interaction.guild.name}**.`)],
        ephemeral: true,
      });
    }

    if (sub === 'color') {
      const hex = interaction.options.getString('hex').trim();
      if (!/^#?[0-9a-fA-F]{6}$/.test(hex)) {
        return interaction.reply({ embeds: [errorEmbed('Invalid Color', 'Provide a 6-digit hex color like `#5865F2`.')], ephemeral: true });
      }
      const normalized = hex.startsWith('#') ? hex.toUpperCase() : `#${hex.toUpperCase()}`;
      await updateGuildBranding(interaction.guildId, { accentColor: normalized });
      return interaction.reply({ embeds: [successEmbed('Accent Color Updated', `Server accent color set to \`${normalized}\`.`)], ephemeral: true });
    }

    if (sub === 'footer') {
      const text = interaction.options.getString('text').trim();
      await updateGuildBranding(interaction.guildId, { footerText: text });
      return interaction.reply({ embeds: [successEmbed('Footer Updated', `Server footer set to: ${text}`)], ephemeral: true });
    }
  },
};
