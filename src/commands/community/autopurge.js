const { SlashCommandBuilder, PermissionFlagsBits, ChannelType } = require('discord.js');
const ms = require('ms');
const AutoPurge = require('../../models/AutoPurge');
const { requirePremium } = require('../../services/premiumService');
const { successEmbed, errorEmbed, infoEmbed, formatDuration } = require('../../utils/embedBuilder');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('autopurge')
    .setDescription('🧹 Automatically purge messages in a channel on a schedule (Premium).')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .setDMPermission(false)
    .addSubcommand(sub =>
      sub
        .setName('set')
        .setDescription('Enable scheduled auto-purge in a text channel.')
        .addStringOption(opt => opt.setName('interval').setDescription('Purge interval (e.g. 5m, 1h, 24h).').setRequired(true))
        .addChannelOption(opt => opt.setName('channel').setDescription('Target channel (defaults to current).').addChannelTypes(ChannelType.GuildText))
    )
    .addSubcommand(sub =>
      sub
        .setName('disable')
        .setDescription('Disable auto-purge in a channel.')
        .addChannelOption(opt => opt.setName('channel').setDescription('Target channel (defaults to current).').addChannelTypes(ChannelType.GuildText))
    )
    .addSubcommand(sub => sub.setName('list').setDescription('List all active auto-purge channels in this server.')),

  async execute(interaction) {
    if (!(await requirePremium(interaction, 'autoPurge', 'Scheduled Auto-Purge'))) return;

    const sub = interaction.options.getSubcommand();

    if (sub === 'set') {
      const raw = interaction.options.getString('interval');
      const intervalMs = ms(raw);
      if (!intervalMs || intervalMs < 60_000 || intervalMs > 7 * 24 * 60 * 60 * 1000) {
        return interaction.reply({
          embeds: [errorEmbed('Invalid Interval', 'Provide an interval between `1m` and `7d` (e.g. `10m`, `1h`, `24h`).')],
          ephemeral: true,
        });
      }

      const channel = interaction.options.getChannel('channel') || interaction.channel;
      await AutoPurge.findOneAndUpdate(
        { channelId: channel.id },
        { $set: { guildId: interaction.guildId, intervalMs, lastRunAt: new Date(), enabled: true } },
        { upsert: true }
      );

      return interaction.reply({
        embeds: [successEmbed('🧹 Auto-Purge Enabled', `Non-pinned messages in ${channel} will be purged every **${formatDuration(intervalMs)}**.`)],
        ephemeral: true,
      });
    }

    if (sub === 'disable') {
      const channel = interaction.options.getChannel('channel') || interaction.channel;
      await AutoPurge.deleteOne({ channelId: channel.id });
      return interaction.reply({
        embeds: [successEmbed('Auto-Purge Disabled', `Disabled scheduled auto-purge in ${channel}.`)],
        ephemeral: true,
      });
    }

    const jobs = await AutoPurge.find({ guildId: interaction.guildId, enabled: true }).lean();
    if (!jobs.length) {
      return interaction.reply({ embeds: [infoEmbed('Auto-Purge Channels', 'No auto-purge schedules configured.')], ephemeral: true });
    }
    const lines = jobs.map(j => `• <#${j.channelId}> — every **${formatDuration(j.intervalMs)}**`);
    return interaction.reply({ embeds: [infoEmbed('🧹 Active Auto-Purge Schedules', lines.join('\n'))], ephemeral: true });
  },
};
