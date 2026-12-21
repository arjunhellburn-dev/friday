const { SlashCommandBuilder, PermissionFlagsBits, ChannelType } = require('discord.js');
const GuildSettings = require('../../models/GuildSettings');
const { buildWelcomePayload } = require('../../services/welcomeService');
const { successEmbed, errorEmbed, infoEmbed } = require('../../utils/embedBuilder');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('welcome')
    .setDescription('👋 Configure welcome messages and Components V2 welcome cards.')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .setDMPermission(false)
    .addSubcommand(sub =>
      sub
        .setName('setup')
        .setDescription('Configure the welcome channel, style, and text.')
        .addChannelOption(opt =>
          opt.setName('channel').setDescription('Channel for welcome messages.').addChannelTypes(ChannelType.GuildText).setRequired(true)
        )
        .addBooleanOption(opt => opt.setName('use_v2').setDescription('Use Components V2 card layout instead of classic embed? (Default: false)'))
        .addStringOption(opt => opt.setName('title').setDescription('Title ({user}, {server}, {memberCount}, {inviter}).').setMaxLength(150))
        .addStringOption(opt => opt.setName('description').setDescription('Body text with placeholders.').setMaxLength(1500))
        .addStringOption(opt => opt.setName('color').setDescription('Hex accent color (e.g. #5865F2).'))
        .addStringOption(opt => opt.setName('banner_url').setDescription('Optional welcome banner image URL.'))
        .addBooleanOption(opt => opt.setName('show_thumbnail').setDescription('Show new member avatar thumbnail?'))
        .addBooleanOption(opt => opt.setName('dm_enabled').setDescription('Also DM new members?'))
        .addStringOption(opt => opt.setName('dm_message').setDescription('DM welcome message text.').setMaxLength(1000))
    )
    .addSubcommand(sub =>
      sub
        .setName('toggle')
        .setDescription('Enable or disable welcome messages.')
        .addBooleanOption(opt => opt.setName('enabled').setDescription('Enable welcome messages?').setRequired(true))
    )
    .addSubcommand(sub => sub.setName('test').setDescription('Send a test welcome message using your account.'))
    .addSubcommand(sub => sub.setName('status').setDescription('View current welcome configuration.')),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    const gs = await GuildSettings.forGuild(interaction.guildId);

    if (sub === 'setup') {
      const channel = interaction.options.getChannel('channel');
      const useV2 = interaction.options.getBoolean('use_v2') ?? gs.welcome?.useV2 ?? false;
      const title = interaction.options.getString('title') ?? gs.welcome?.title ?? 'Welcome to {server}!';
      const description = interaction.options.getString('description') ?? gs.welcome?.description ?? 'Hey {user}, welcome to **{server}**! You are member **#{memberCount}**.';
      const color = interaction.options.getString('color') ?? gs.welcome?.color ?? '#5865F2';
      const bannerUrl = interaction.options.getString('banner_url') ?? gs.welcome?.bannerUrl ?? null;
      const showThumbnail = interaction.options.getBoolean('show_thumbnail') ?? gs.welcome?.showThumbnail ?? true;
      const dmEnabled = interaction.options.getBoolean('dm_enabled') ?? gs.welcome?.dmEnabled ?? false;
      const dmMessage = interaction.options.getString('dm_message') ?? gs.welcome?.dmMessage ?? 'Welcome to **{server}**, {user.name}! Enjoy your stay.';

      await GuildSettings.updateOne(
        { guildId: interaction.guildId },
        {
          $set: {
            'welcome.enabled': true,
            'welcome.channelId': channel.id,
            'welcome.useV2': useV2,
            'welcome.title': title,
            'welcome.description': description,
            'welcome.color': color,
            'welcome.bannerUrl': bannerUrl,
            'welcome.showThumbnail': showThumbnail,
            'welcome.dmEnabled': dmEnabled,
            'welcome.dmMessage': dmMessage,
          },
        }
      );

      return interaction.reply({
        embeds: [
          successEmbed(
            'Welcome System Configured',
            `**Channel:** ${channel}\n**Layout:** ${useV2 ? 'Components V2 Card' : 'Classic Embed'}\n**DM Welcome:** ${dmEnabled ? 'Enabled' : 'Disabled'}\n\nRun \`/welcome test\` to preview it!`
          ),
        ],
        ephemeral: true,
      });
    }

    if (sub === 'toggle') {
      const enabled = interaction.options.getBoolean('enabled');
      await GuildSettings.updateOne({ guildId: interaction.guildId }, { $set: { 'welcome.enabled': enabled } });
      return interaction.reply({
        embeds: [successEmbed('Welcome Updated', `Welcome messages are now **${enabled ? 'Enabled' : 'Disabled'}**.`)],
        ephemeral: true,
      });
    }

    if (sub === 'test') {
      const targetChannel = (gs.welcome?.channelId && interaction.guild.channels.cache.get(gs.welcome.channelId)) || interaction.channel;
      if (!targetChannel?.isTextBased()) {
        return interaction.reply({ embeds: [errorEmbed('Channel Error', 'Configured welcome channel is invalid.')], ephemeral: true });
      }
      const payload = await buildWelcomePayload(interaction.member, interaction.user.id, interaction.guild);
      await targetChannel.send(payload);
      return interaction.reply({ embeds: [successEmbed('Test Sent', `Sent a welcome preview to ${targetChannel}.`)], ephemeral: true });
    }

    const cfg = gs.welcome || {};
    return interaction.reply({
      embeds: [
        infoEmbed(
          'Welcome Configuration',
          `**Enabled:** ${cfg.enabled ? '🟢 Yes' : '🔴 No'}\n**Channel:** ${cfg.channelId ? `<#${cfg.channelId}>` : 'Not set'}\n**Layout:** ${cfg.useV2 ? 'Components V2' : 'Classic Embed'}\n**DM Welcome:** ${cfg.dmEnabled ? 'Yes' : 'No'}\n**Placeholders:** \`{user}\`, \`{user.tag}\`, \`{user.name}\`, \`{server}\`, \`{memberCount}\`, \`{inviter}\``
        ),
      ],
      ephemeral: true,
    });
  },
};
