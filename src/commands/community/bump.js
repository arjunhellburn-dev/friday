const { SlashCommandBuilder, PermissionFlagsBits, ChannelType } = require('discord.js');
const GuildSettings = require('../../models/GuildSettings');
const { buildV2Card } = require('../../utils/v2ComponentBuilder');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('bump')
    .setDescription('📣 Configure Disboard bump reminders and bumper coin rewards.')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .setDMPermission(false)
    .addSubcommand(sub =>
      sub
        .setName('setup')
        .setDescription('Configure bump reminder channel, ping role, and coin reward.')
        .addChannelOption(opt => opt.setName('channel').setDescription('Channel where Disboard bumps happen.').addChannelTypes(ChannelType.GuildText).setRequired(true))
        .addRoleOption(opt => opt.setName('role').setDescription('Optional @Bump role to ping when ready.'))
        .addIntegerOption(opt => opt.setName('cash_reward').setDescription('Coins awarded to the bumper (0 to disable).').setMinValue(0).setMaxValue(50000))
    )
    .addSubcommand(sub =>
      sub
        .setName('toggle')
        .setDescription('Enable or disable bump reminders.')
        .addBooleanOption(opt => opt.setName('enabled').setDescription('Enable bump reminders?').setRequired(true))
    )
    .addSubcommand(sub => sub.setName('status').setDescription('View current bump reminder configuration.')),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    const guildId = interaction.guildId || interaction.guild?.id;
    const gs = await GuildSettings.forGuild(guildId);

    if (sub === 'setup') {
      const channel = interaction.options.getChannel('channel');
      const role = interaction.options.getRole('role');
      const cashReward = interaction.options.getInteger('cash_reward') ?? gs.bump?.cashReward ?? 250;

      await GuildSettings.updateOne(
        { guildId },
        {
          $set: {
            'bump.enabled': true,
            'bump.channelId': channel.id,
            'bump.roleId': role ? role.id : (gs.bump?.roleId ?? null),
            'bump.cashReward': cashReward,
          },
        }
      );

      return interaction.reply(buildV2Card({
        accentColor: '#2ecc71',
        title: '✅ Bump Reminder Configured',
        body: `**Channel:** ${channel}\n**Ping Role:** ${role ? role : (gs.bump?.roleId ? `<@&${gs.bump.roleId}>` : 'None')}\n**Coin Reward:** ${cashReward.toLocaleString()} coins`,
        footerText: 'F.R.I.D.A.Y  •  Bump Reminder',
        ephemeral: true,
      }));
    }

    if (sub === 'toggle') {
      const enabled = interaction.options.getBoolean('enabled');
      await GuildSettings.updateOne({ guildId }, { $set: { 'bump.enabled': enabled } });
      return interaction.reply(buildV2Card({
        accentColor: '#2ecc71',
        title: '✅ Bump Reminder Updated',
        body: `Bump reminders are now **${enabled ? 'Enabled' : 'Disabled'}**.`,
        ephemeral: true,
      }));
    }

    const cfg = gs.bump || {};
    const nextText = cfg.nextReminderAt && !cfg.reminded
      ? `<t:${Math.floor(new Date(cfg.nextReminderAt).getTime() / 1000)}:R>`
      : 'Ready / No active timer';

    return interaction.reply(buildV2Card({
      title: '📣 Bump Reminder Status',
      body: `**Enabled:** ${cfg.enabled ? '🟢 Yes' : '🔴 No'}\n**Channel:** ${cfg.channelId ? `<#${cfg.channelId}>` : 'Not set'}\n**Ping Role:** ${cfg.roleId ? `<@&${cfg.roleId}>` : 'None'}\n**Coin Reward:** ${(cfg.cashReward ?? 250).toLocaleString()} coins\n**Next Reminder:** ${nextText}`,
      footerText: 'F.R.I.D.A.Y  •  Bump Reminder',
      ephemeral: true,
    }));
  },
};
