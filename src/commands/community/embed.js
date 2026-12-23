const { SlashCommandBuilder, PermissionFlagsBits, ChannelType, EmbedBuilder } = require('discord.js');
const EmbedTemplate = require('../../models/EmbedTemplate');
const { getGuildBranding } = require('../../services/brandingService');
const { parseAccentColor } = require('../../utils/v2ComponentBuilder');
const { getGuildLimits, buildUpgradePayload } = require('../../services/premiumService');
const config = require('../../config');
const { successEmbed, errorEmbed, infoEmbed } = require('../../utils/embedBuilder');

function buildCustomEmbed(data, branding) {
  const embed = new EmbedBuilder()
    .setColor(parseAccentColor(data.color || branding.accentColor));

  if (data.title) embed.setTitle(data.title);
  if (data.description) embed.setDescription(data.description);
  if (data.imageUrl) embed.setImage(data.imageUrl);
  if (data.thumbnailUrl) embed.setThumbnail(data.thumbnailUrl);
  if (data.footerText || branding.footerText) {
    embed.setFooter({
      text: data.footerText || branding.footerText,
      iconURL: branding.logoUrl || undefined,
    });
  }
  embed.setTimestamp();
  return embed;
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('embed')
    .setDescription('📝 Create, edit, and manage custom embeds & templates.')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .setDMPermission(false)
    .addSubcommand(sub =>
      sub
        .setName('create')
        .setDescription('Send a custom embed to a channel.')
        .addStringOption(opt => opt.setName('title').setDescription('Embed title.').setRequired(true).setMaxLength(256))
        .addStringOption(opt => opt.setName('description').setDescription('Embed description.').setRequired(true).setMaxLength(4000))
        .addChannelOption(opt => opt.setName('channel').setDescription('Target channel (defaults to current).').addChannelTypes(ChannelType.GuildText))
        .addStringOption(opt => opt.setName('color').setDescription('Hex color (e.g. #5865F2).'))
        .addStringOption(opt => opt.setName('image').setDescription('Large image/banner URL.'))
        .addStringOption(opt => opt.setName('thumbnail').setDescription('Thumbnail image URL.'))
        .addStringOption(opt => opt.setName('footer').setDescription('Custom footer text.').setMaxLength(200))
    )
    .addSubcommand(sub =>
      sub
        .setName('edit')
        .setDescription('Edit an existing embed sent by F.R.I.D.A.Y.')
        .addStringOption(opt => opt.setName('message_id').setDescription('Message ID to edit.').setRequired(true))
        .addStringOption(opt => opt.setName('title').setDescription('New title.').setMaxLength(256))
        .addStringOption(opt => opt.setName('description').setDescription('New description.').setMaxLength(4000))
        .addStringOption(opt => opt.setName('color').setDescription('New hex color.'))
        .addChannelOption(opt => opt.setName('channel').setDescription('Channel containing the message.').addChannelTypes(ChannelType.GuildText))
    )
    .addSubcommand(sub =>
      sub
        .setName('save-template')
        .setDescription('Save a reusable embed template.')
        .addStringOption(opt => opt.setName('name').setDescription('Template name.').setRequired(true).setMaxLength(50))
        .addStringOption(opt => opt.setName('title').setDescription('Embed title.').setRequired(true).setMaxLength(256))
        .addStringOption(opt => opt.setName('description').setDescription('Embed description.').setRequired(true).setMaxLength(4000))
        .addStringOption(opt => opt.setName('color').setDescription('Hex color.'))
        .addStringOption(opt => opt.setName('image').setDescription('Image URL.'))
        .addStringOption(opt => opt.setName('thumbnail').setDescription('Thumbnail URL.'))
        .addStringOption(opt => opt.setName('footer').setDescription('Footer text.'))
    )
    .addSubcommand(sub =>
      sub
        .setName('send-template')
        .setDescription('Send a saved embed template.')
        .addStringOption(opt => opt.setName('name').setDescription('Template name.').setRequired(true).setAutocomplete(true))
        .addChannelOption(opt => opt.setName('channel').setDescription('Target channel.').addChannelTypes(ChannelType.GuildText))
    )
    .addSubcommand(sub => sub.setName('list-templates').setDescription('List all saved embed templates.')),

  async autocomplete(interaction) {
    const focused = interaction.options.getFocused().toLowerCase();
    const list = await EmbedTemplate.find({ guildId: interaction.guildId }).select('name title').lean();
    const choices = list
      .filter(t => t.name.includes(focused))
      .slice(0, 25)
      .map(t => ({ name: `${t.name} — ${t.title || 'Untitled'}`.slice(0, 100), value: t.name }));
    await interaction.respond(choices);
  },

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    const branding = await getGuildBranding(interaction.guildId);

    if (sub === 'create') {
      const channel = interaction.options.getChannel('channel') || interaction.channel;
      const embed = buildCustomEmbed({
        title: interaction.options.getString('title'),
        description: interaction.options.getString('description'),
        color: interaction.options.getString('color'),
        imageUrl: interaction.options.getString('image'),
        thumbnailUrl: interaction.options.getString('thumbnail') || branding.logoUrl,
        footerText: interaction.options.getString('footer'),
      }, branding);

      const msg = await channel.send({ embeds: [embed] });
      return interaction.reply({ embeds: [successEmbed('Embed Sent', `Sent to ${channel} (\`${msg.id}\`).`)], ephemeral: true });
    }

    if (sub === 'edit') {
      const messageId = interaction.options.getString('message_id').trim();
      const channel = interaction.options.getChannel('channel') || interaction.channel;
      const msg = await channel.messages.fetch(messageId).catch(() => null);
      if (!msg || msg.author?.id !== interaction.client.user.id) {
        return interaction.reply({ embeds: [errorEmbed('Not Found', 'Could not find a message sent by me with that ID.')], ephemeral: true });
      }

      const old = msg.embeds[0];
      const updated = EmbedBuilder.from(old || new EmbedBuilder());
      const title = interaction.options.getString('title');
      const description = interaction.options.getString('description');
      const color = interaction.options.getString('color');
      if (title) updated.setTitle(title);
      if (description) updated.setDescription(description);
      if (color) updated.setColor(parseAccentColor(color));

      await msg.edit({ embeds: [updated] });
      return interaction.reply({ embeds: [successEmbed('Embed Updated', `Updated message \`${messageId}\`.`)], ephemeral: true });
    }

    if (sub === 'save-template') {
      const name = interaction.options.getString('name').toLowerCase().trim();
      if (config.premiumCmds?.unlimitedEmbedTemplates) {
        const limits = await getGuildLimits(interaction.guildId);
        const existing = await EmbedTemplate.findOne({ guildId: interaction.guildId, name }).lean();
        if (!existing) {
          const count = await EmbedTemplate.countDocuments({ guildId: interaction.guildId });
          if (count >= limits.maxEmbedTemplates) {
            return interaction.reply(buildUpgradePayload(`More than ${limits.maxEmbedTemplates} Embed Templates`));
          }
        }
      }
      await EmbedTemplate.findOneAndUpdate(
        { guildId: interaction.guildId, name },
        {
          $set: {
            title: interaction.options.getString('title'),
            description: interaction.options.getString('description'),
            color: interaction.options.getString('color') || branding.accentColor,
            imageUrl: interaction.options.getString('image') || null,
            thumbnailUrl: interaction.options.getString('thumbnail') || null,
            footerText: interaction.options.getString('footer') || null,
            createdBy: interaction.user.id,
          },
        },
        { upsert: true }
      );
      return interaction.reply({ embeds: [successEmbed('Template Saved', `Saved embed template \`${name}\`.`)], ephemeral: true });
    }

    if (sub === 'send-template') {
      const name = interaction.options.getString('name').toLowerCase().trim();
      const tpl = await EmbedTemplate.findOne({ guildId: interaction.guildId, name }).lean();
      if (!tpl) {
        return interaction.reply({ embeds: [errorEmbed('Not Found', `No template named \`${name}\`.`)], ephemeral: true });
      }
      const channel = interaction.options.getChannel('channel') || interaction.channel;
      await channel.send({ embeds: [buildCustomEmbed(tpl, branding)] });
      return interaction.reply({ embeds: [successEmbed('Template Sent', `Sent \`${name}\` to ${channel}.`)], ephemeral: true });
    }

    if (sub === 'list-templates') {
      const list = await EmbedTemplate.find({ guildId: interaction.guildId }).lean();
      if (!list.length) {
        return interaction.reply({ embeds: [infoEmbed('Embed Templates', 'No templates saved yet.')], ephemeral: true });
      }
      const lines = list.map(t => `• \`${t.name}\` — **${t.title || 'Untitled'}**`);
      return interaction.reply({ embeds: [infoEmbed('Saved Embed Templates', lines.join('\n'))], ephemeral: true });
    }
  },
};
