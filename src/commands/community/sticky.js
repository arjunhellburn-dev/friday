const { SlashCommandBuilder, PermissionFlagsBits, ChannelType } = require('discord.js');
const StickyMessage = require('../../models/StickyMessage');
const { requirePremium } = require('../../services/premiumService');
const { buildV2Card } = require('../../utils/v2ComponentBuilder');
const { successEmbed, infoEmbed } = require('../../utils/embedBuilder');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('sticky')
    .setDescription('📌 Keep a sticky message always at the bottom of a channel (Premium).')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .setDMPermission(false)
    .addSubcommand(sub =>
      sub
        .setName('set')
        .setDescription('Set or update the sticky message for a channel.')
        .addStringOption(opt => opt.setName('content').setDescription('Sticky message text.').setRequired(true).setMaxLength(1500))
        .addStringOption(opt => opt.setName('title').setDescription('Optional heading (default: 📌 Sticky Note).').setMaxLength(100))
        .addChannelOption(opt => opt.setName('channel').setDescription('Target channel (defaults to current).').addChannelTypes(ChannelType.GuildText))
    )
    .addSubcommand(sub =>
      sub
        .setName('remove')
        .setDescription('Remove the sticky message from a channel.')
        .addChannelOption(opt => opt.setName('channel').setDescription('Target channel (defaults to current).').addChannelTypes(ChannelType.GuildText))
    )
    .addSubcommand(sub => sub.setName('list').setDescription('List all sticky messages in this server.')),

  async execute(interaction) {
    if (!(await requirePremium(interaction, 'stickyMessages', 'Sticky Messages'))) return;

    const sub = interaction.options.getSubcommand();

    if (sub === 'set') {
      const content = interaction.options.getString('content');
      const title = interaction.options.getString('title') || '📌 Sticky Note';
      const channel = interaction.options.getChannel('channel') || interaction.channel;

      const existing = await StickyMessage.findOne({ channelId: channel.id });
      if (existing?.lastMessageId) {
        const old = await channel.messages.fetch(existing.lastMessageId).catch(() => null);
        if (old) await old.delete().catch(() => {});
      }

      const sent = await channel.send(buildV2Card({
        title,
        body: content,
        footerText: 'F.R.I.D.A.Y  •  Sticky Message',
      }));

      await StickyMessage.findOneAndUpdate(
        { channelId: channel.id },
        { $set: { guildId: interaction.guildId, title, content, lastMessageId: sent.id, enabled: true } },
        { upsert: true }
      );

      return interaction.reply({
        embeds: [successEmbed('📌 Sticky Message Set', `Sticky message posted in ${channel}.`)],
        ephemeral: true,
      });
    }

    if (sub === 'remove') {
      const channel = interaction.options.getChannel('channel') || interaction.channel;
      const existing = await StickyMessage.findOneAndDelete({ channelId: channel.id });
      if (existing?.lastMessageId) {
        const old = await channel.messages.fetch(existing.lastMessageId).catch(() => null);
        if (old) await old.delete().catch(() => {});
      }
      return interaction.reply({
        embeds: [successEmbed('Sticky Removed', `Removed sticky message from ${channel}.`)],
        ephemeral: true,
      });
    }

    const list = await StickyMessage.find({ guildId: interaction.guildId, enabled: true }).lean();
    if (!list.length) {
      return interaction.reply({ embeds: [infoEmbed('Sticky Messages', 'No sticky messages configured.')], ephemeral: true });
    }
    const lines = list.map(s => `• <#${s.channelId}> — **${s.title}**`);
    return interaction.reply({ embeds: [infoEmbed('📌 Active Sticky Messages', lines.join('\n'))], ephemeral: true });
  },
};
