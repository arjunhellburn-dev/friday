const { SlashCommandBuilder, PermissionFlagsBits, ChannelType } = require('discord.js');
const { successEmbed, errorEmbed } = require('../../utils/embedBuilder');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('lockdown')
    .setDescription('🚨 Emergency server-wide lockdown across all text channels.')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .setDMPermission(false)
    .addSubcommand(sub =>
      sub
        .setName('start')
        .setDescription('Lock all text channels for @everyone.')
        .addStringOption(opt => opt.setName('reason').setDescription('Reason for lockdown.').setMaxLength(300))
    )
    .addSubcommand(sub =>
      sub
        .setName('end')
        .setDescription('Lift the server-wide lockdown.')
        .addStringOption(opt => opt.setName('reason').setDescription('Reason for lifting lockdown.').setMaxLength(300))
    ),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    const reason = interaction.options.getString('reason') || 'Emergency server lockdown';
    const me = interaction.guild.members.me;

    if (!me?.permissions.has(PermissionFlagsBits.ManageChannels)) {
      return interaction.reply({ embeds: [errorEmbed('Missing Permission', 'I need **Manage Channels** permission.')], ephemeral: true });
    }

    await interaction.deferReply();
    const everyoneId = interaction.guild.roles.everyone.id;
    const isStart = sub === 'start';
    let count = 0;

    for (const ch of interaction.guild.channels.cache.values()) {
      if (ch.type !== ChannelType.GuildText) continue;
      try {
        await ch.permissionOverwrites.edit(everyoneId, { SendMessages: isStart ? false : null }, { reason: `[Lockdown] ${reason}` });
        count++;
      } catch {
        // Skip channels bot cannot manage
      }
    }

    return interaction.editReply({
      embeds: [
        successEmbed(
          isStart ? '🚨 Server Lockdown Active' : '🔓 Server Lockdown Lifted',
          `${isStart ? 'Locked' : 'Unlocked'} **${count}** text channel(s).\n**Reason:** ${reason}`
        ),
      ],
    });
  },
};
