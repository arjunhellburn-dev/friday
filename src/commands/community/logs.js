const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  ChannelType,
} = require('discord.js');
const GuildSettings = require('../../models/GuildSettings');
const { successEmbed, infoEmbed } = require('../../utils/embedBuilder');
const { toV2MessagePayload } = require('../../utils/v2ComponentBuilder');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('logs')
    .setDescription('Configure server message audit logging (deletes & edits)')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand((sub) =>
      sub
        .setName('setup')
        .setDescription('Set the audit log channel and enable logging')
        .addChannelOption((opt) =>
          opt
            .setName('channel')
            .setDescription('Text channel where message logs will be sent')
            .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
            .setRequired(true)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('toggle')
        .setDescription('Enable or disable audit log categories')
        .addStringOption((opt) =>
          opt
            .setName('type')
            .setDescription('Which log setting to toggle')
            .setRequired(true)
            .addChoices(
              { name: 'All Audit Logs', value: 'all' },
              { name: 'Message Deletes', value: 'deletes' },
              { name: 'Message Edits', value: 'edits' }
            )
        )
        .addBooleanOption((opt) =>
          opt.setName('enabled').setDescription('Turn on or off').setRequired(true)
        )
    )
    .addSubcommand((sub) =>
      sub.setName('status').setDescription('View current audit log configuration')
    ),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    const gs = await GuildSettings.forGuild(interaction.guildId);

    if (sub === 'setup') {
      const channel = interaction.options.getChannel('channel', true);
      gs.auditLogs.channelId = channel.id;
      gs.auditLogs.enabled = true;
      gs.auditLogs.logDeletes = true;
      gs.auditLogs.logEdits = true;
      await gs.save();

      return interaction.reply(
        toV2MessagePayload({
          embeds: [
            successEmbed(
              'Audit Logs Configured',
              `Message delete and edit logs will now be sent to <#${channel.id}>.`
            ),
          ],
          ephemeral: true,
        })
      );
    }

    if (sub === 'toggle') {
      const type = interaction.options.getString('type', true);
      const enabled = interaction.options.getBoolean('enabled', true);

      if (type === 'all') gs.auditLogs.enabled = enabled;
      else if (type === 'deletes') gs.auditLogs.logDeletes = enabled;
      else if (type === 'edits') gs.auditLogs.logEdits = enabled;
      await gs.save();

      const labelMap = {
        all: 'Audit Logging',
        deletes: 'Message Delete Logs',
        edits: 'Message Edit Logs',
      };

      return interaction.reply(
        toV2MessagePayload({
          embeds: [
            successEmbed(
              'Audit Log Setting Updated',
              `**${labelMap[type]}** is now **${enabled ? 'Enabled' : 'Disabled'}**.`
            ),
          ],
          ephemeral: true,
        })
      );
    }

    if (sub === 'status') {
      const cfg = gs.auditLogs || {};
      return interaction.reply(
        toV2MessagePayload({
          embeds: [
            infoEmbed(
              'Audit Log Status',
              [
                `**Master Switch:** ${cfg.enabled ? 'Enabled' : 'Disabled'}`,
                `**Log Channel:** ${cfg.channelId ? `<#${cfg.channelId}>` : '*Not configured*'}`,
                `**Message Deletes:** ${cfg.logDeletes !== false ? 'Enabled' : 'Disabled'}`,
                `**Message Edits:** ${cfg.logEdits !== false ? 'Enabled' : 'Disabled'}`,
              ].join('\n')
            ),
          ],
          ephemeral: true,
        })
      );
    }
  },
};
