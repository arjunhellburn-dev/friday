const { SlashCommandBuilder, PermissionFlagsBits, ChannelType } = require('discord.js');
const ms = require('ms');
const { successEmbed, errorEmbed, formatDuration } = require('../../utils/embedBuilder');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('slowmode')
    .setDescription('🐢 Set or disable slowmode in a text channel.')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)
    .setDMPermission(false)
    .addStringOption(opt =>
      opt.setName('duration').setDescription('Slowmode duration (e.g. 5s, 30s, 5m, 1h, or "off" / "0").').setRequired(true)
    )
    .addChannelOption(opt =>
      opt.setName('channel').setDescription('Target channel (defaults to current).').addChannelTypes(ChannelType.GuildText)
    ),

  async execute(interaction) {
    const raw = interaction.options.getString('duration').trim().toLowerCase();
    const channel = interaction.options.getChannel('channel') || interaction.channel;

    let seconds = 0;
    if (raw !== 'off' && raw !== '0' && raw !== 'disable') {
      const parsedMs = ms(raw);
      if (!parsedMs || parsedMs < 1000 || parsedMs > 6 * 60 * 60 * 1000) {
        return interaction.reply({
          embeds: [errorEmbed('Invalid Duration', 'Provide a slowmode between `1s` and `6h` (or `off` to disable).')],
          ephemeral: true,
        });
      }
      seconds = Math.floor(parsedMs / 1000);
    }

    await channel.setRateLimitPerUser(seconds, `Slowmode set by ${interaction.user.tag}`);
    return interaction.reply({
      embeds: [
        successEmbed(
          seconds === 0 ? 'Slowmode Disabled' : '🐢 Slowmode Updated',
          seconds === 0
            ? `Slowmode disabled in ${channel}.`
            : `Slowmode in ${channel} set to **${formatDuration(seconds * 1000)}**.`
        ),
      ],
    });
  },
};
