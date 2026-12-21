const { SlashCommandBuilder, PermissionFlagsBits, ChannelType } = require('discord.js');
const GuildSettings = require('../../models/GuildSettings');
const { successEmbed, infoEmbed } = require('../../utils/embedBuilder');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('starboard')
    .setDescription('⭐ Configure the server starboard.')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .setDMPermission(false)
    .addSubcommand(sub =>
      sub
        .setName('setup')
        .setDescription('Configure starboard channel, threshold, and emoji.')
        .addChannelOption(opt =>
          opt.setName('channel').setDescription('Starboard channel.').addChannelTypes(ChannelType.GuildText).setRequired(true)
        )
        .addIntegerOption(opt =>
          opt.setName('threshold').setDescription('Stars required (default 3).').setMinValue(1).setMaxValue(50)
        )
        .addStringOption(opt => opt.setName('emoji').setDescription('Reaction emoji (default ⭐).'))
        .addBooleanOption(opt => opt.setName('selfstar').setDescription('Allow authors to star their own messages?'))
    )
    .addSubcommand(sub =>
      sub
        .setName('toggle')
        .setDescription('Enable or disable the starboard.')
        .addBooleanOption(opt => opt.setName('enabled').setDescription('Enable starboard?').setRequired(true))
    )
    .addSubcommand(sub => sub.setName('status').setDescription('View current starboard settings.')),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    const gs = await GuildSettings.forGuild(interaction.guildId);

    if (sub === 'setup') {
      const channel = interaction.options.getChannel('channel');
      const threshold = interaction.options.getInteger('threshold') ?? gs.starboard?.threshold ?? 3;
      const emoji = interaction.options.getString('emoji') ?? gs.starboard?.emoji ?? '⭐';
      const selfStar = interaction.options.getBoolean('selfstar') ?? gs.starboard?.selfStar ?? false;

      await GuildSettings.updateOne(
        { guildId: interaction.guildId },
        {
          $set: {
            'starboard.enabled': true,
            'starboard.channelId': channel.id,
            'starboard.threshold': threshold,
            'starboard.emoji': emoji,
            'starboard.selfStar': selfStar,
          },
        }
      );

      return interaction.reply({
        embeds: [
          successEmbed(
            'Starboard Configured',
            `**Channel:** ${channel}\n**Threshold:** ${threshold}\n**Emoji:** ${emoji}\n**Self-Star:** ${selfStar ? 'Allowed' : 'Disabled'}`
          ),
        ],
        ephemeral: true,
      });
    }

    if (sub === 'toggle') {
      const enabled = interaction.options.getBoolean('enabled');
      await GuildSettings.updateOne({ guildId: interaction.guildId }, { $set: { 'starboard.enabled': enabled } });
      return interaction.reply({
        embeds: [successEmbed('Starboard Updated', `Starboard is now **${enabled ? 'Enabled' : 'Disabled'}**.`)],
        ephemeral: true,
      });
    }

    const cfg = gs.starboard || {};
    return interaction.reply({
      embeds: [
        infoEmbed(
          'Starboard Status',
          `**Enabled:** ${cfg.enabled ? '🟢 Yes' : '🔴 No'}\n**Channel:** ${cfg.channelId ? `<#${cfg.channelId}>` : 'Not set'}\n**Threshold:** ${cfg.threshold ?? 3}\n**Emoji:** ${cfg.emoji ?? '⭐'}\n**Self-Star:** ${cfg.selfStar ? 'Yes' : 'No'}`
        ),
      ],
      ephemeral: true,
    });
  },
};
