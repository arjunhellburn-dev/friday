const { SlashCommandBuilder, PermissionFlagsBits, ChannelType } = require('discord.js');
const GuildSettings = require('../../models/GuildSettings');
const { buildBoostPayload } = require('../../services/boostService');
const { buildV2Card } = require('../../utils/v2ComponentBuilder');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('boost')
    .setDescription('🚀 Configure server booster thank-you announcements and coin rewards.')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .setDMPermission(false)
    .addSubcommand(sub =>
      sub
        .setName('setup')
        .setDescription('Configure boost announcement channel, message, and coin reward.')
        .addChannelOption(opt => opt.setName('channel').setDescription('Channel for boost announcements.').addChannelTypes(ChannelType.GuildText).setRequired(true))
        .addStringOption(opt => opt.setName('message').setDescription('Message ({user}, {user.name}, {server}, {boostCount}, {boostTier}).').setMaxLength(1000))
        .addStringOption(opt => opt.setName('color').setDescription('Hex accent color (default #f47fff).'))
        .addIntegerOption(opt => opt.setName('cash_reward').setDescription('Coins awarded to boosters (0 to disable).').setMinValue(0).setMaxValue(100000))
    )
    .addSubcommand(sub =>
      sub
        .setName('toggle')
        .setDescription('Enable or disable boost announcements.')
        .addBooleanOption(opt => opt.setName('enabled').setDescription('Enable boost announcements?').setRequired(true))
    )
    .addSubcommand(sub => sub.setName('test').setDescription('Send a test boost announcement preview.')),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    const guildId = interaction.guildId || interaction.guild?.id;
    const gs = await GuildSettings.forGuild(guildId);

    if (sub === 'setup') {
      const channel = interaction.options.getChannel('channel');
      const message = interaction.options.getString('message') ?? gs.boost?.message ?? 'Thank you {user} for boosting **{server}**! We now have **{boostCount}** boosts!';
      const color = interaction.options.getString('color') ?? gs.boost?.color ?? '#f47fff';
      const cashReward = interaction.options.getInteger('cash_reward') ?? gs.boost?.cashReward ?? 500;

      await GuildSettings.updateOne(
        { guildId },
        {
          $set: {
            'boost.enabled': true,
            'boost.channelId': channel.id,
            'boost.message': message,
            'boost.color': color,
            'boost.cashReward': cashReward,
          },
        }
      );

      return interaction.reply(buildV2Card({
        accentColor: color,
        title: '✅ Boost Announcements Configured',
        body: `**Channel:** ${channel}\n**Coin Reward:** ${cashReward.toLocaleString()} coins\nRun \`/boost test\` to preview!`,
        footerText: 'F.R.I.D.A.Y  •  Booster System',
        ephemeral: true,
      }));
    }

    if (sub === 'toggle') {
      const enabled = interaction.options.getBoolean('enabled');
      await GuildSettings.updateOne({ guildId }, { $set: { 'boost.enabled': enabled } });
      return interaction.reply(buildV2Card({
        accentColor: '#2ecc71',
        title: '✅ Boost Announcements Updated',
        body: `Boost announcements are now **${enabled ? 'Enabled' : 'Disabled'}**.`,
        ephemeral: true,
      }));
    }

    const targetChannel = (gs.boost?.channelId && interaction.guild.channels.cache.get(gs.boost.channelId)) || interaction.channel;
    const payload = buildBoostPayload({ member: interaction.member, guild: interaction.guild, cfg: gs.boost || {} });
    await targetChannel.send(payload);
    return interaction.reply(buildV2Card({
      accentColor: '#2ecc71',
      title: '✅ Test Sent',
      body: `Sent a boost preview to ${targetChannel}.`,
      ephemeral: true,
    }));
  },
};
