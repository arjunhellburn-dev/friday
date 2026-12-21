const { SlashCommandBuilder, PermissionFlagsBits, ChannelType } = require('discord.js');
const GuildSettings = require('../../models/GuildSettings');
const { buildControlPanel } = require('../../services/joinToCreateService');
const { successEmbed, errorEmbed, infoEmbed } = require('../../utils/embedBuilder');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('jointocreate')
    .setDescription('🎙️ Configure Join-to-Create temporary voice channels & interface.')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)
    .setDMPermission(false)
    .addSubcommand(sub =>
      sub
        .setName('setup')
        .setDescription('Set or auto-create the trigger voice channel and category.')
        .addChannelOption(opt =>
          opt.setName('channel').setDescription('Trigger voice channel (leave blank to auto-create "➕ Join to Create").').addChannelTypes(ChannelType.GuildVoice).setRequired(false)
        )
        .addChannelOption(opt =>
          opt.setName('category').setDescription('Category for created VCs.').addChannelTypes(ChannelType.GuildCategory).setRequired(false)
        )
        .addStringOption(opt =>
          opt.setName('name_template').setDescription("Name template (use {user} for member name). Default: {user}'s VC").setMaxLength(80)
        )
        .addIntegerOption(opt =>
          opt.setName('user_limit').setDescription('Default user limit (0 = unlimited).').setMinValue(0).setMaxValue(99)
        )
    )
    .addSubcommand(sub =>
      sub
        .setName('interface')
        .setDescription('Post the 16-button VC management interface in a text channel.')
        .addChannelOption(opt =>
          opt.setName('channel').setDescription('Text channel to post the interface in (defaults to current).').addChannelTypes(ChannelType.GuildText)
        )
    )
    .addSubcommand(sub => sub.setName('disable').setDescription('Disable Join-to-Create temporary voice channels.'))
    .addSubcommand(sub => sub.setName('status').setDescription('Show current Join-to-Create configuration.')),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    const gs = await GuildSettings.forGuild(interaction.guildId);

    if (sub === 'interface') {
      const channel = interaction.options.getChannel('channel') || interaction.channel;
      const panel = await buildControlPanel(null, null, interaction.guild);
      await channel.send(panel);
      return interaction.reply({
        embeds: [successEmbed('Interface Posted', `Posted the 16-button VC interface in ${channel}.`)],
        ephemeral: true,
      });
    }

    if (sub === 'setup') {
      const me = interaction.guild.members.me;
      if (!me?.permissions.has([PermissionFlagsBits.ManageChannels, PermissionFlagsBits.MoveMembers])) {
        return interaction.reply({
          embeds: [errorEmbed('Missing Bot Permissions', 'I need **Manage Channels** and **Move Members** permissions to run Join-to-Create.')],
          ephemeral: true,
        });
      }

      let channel = interaction.options.getChannel('channel');
      const category = interaction.options.getChannel('category');
      const defaultName = interaction.options.getString('name_template') || "{user}'s VC";
      const userLimit = interaction.options.getInteger('user_limit') ?? 0;

      if (!channel) {
        channel = await interaction.guild.channels.create({
          name: '➕ Join to Create',
          type: ChannelType.GuildVoice,
          parent: category?.id ?? null,
        });
      }

      await GuildSettings.updateOne(
        { guildId: interaction.guildId },
        {
          $set: {
            'joinToCreate.enabled': true,
            'joinToCreate.triggerChannelId': channel.id,
            'joinToCreate.categoryId': category?.id ?? channel.parentId ?? null,
            'joinToCreate.defaultName': defaultName,
            'joinToCreate.userLimit': userLimit,
          },
        }
      );

      return interaction.reply({
        embeds: [
          successEmbed(
            'Join-to-Create Configured',
            `**Trigger Channel:** ${channel}\n**Category:** ${category ?? (channel.parent ? channel.parent : 'Default')}\n**Name Template:** \`${defaultName}\`\n**Default Limit:** ${userLimit || 'Unlimited'}`
          ),
        ],
        ephemeral: true,
      });
    }

    if (sub === 'disable') {
      await GuildSettings.updateOne({ guildId: interaction.guildId }, { $set: { 'joinToCreate.enabled': false } });
      return interaction.reply({ embeds: [successEmbed('Join-to-Create Disabled', 'Temporary voice channel creation is now disabled.')], ephemeral: true });
    }

    const cfg = gs.joinToCreate || {};
    return interaction.reply({
      embeds: [
        infoEmbed(
          'Join-to-Create Status',
          `**Enabled:** ${cfg.enabled ? '🟢 Yes' : '🔴 No'}\n**Trigger Channel:** ${cfg.triggerChannelId ? `<#${cfg.triggerChannelId}>` : 'Not set'}\n**Name Template:** \`${cfg.defaultName || "{user}'s VC"}\`\n**Default Limit:** ${cfg.userLimit || 'Unlimited'}`
        ),
      ],
      ephemeral: true,
    });
  },
};
