const { SlashCommandBuilder, ActivityType } = require('discord.js');
const { requireDeveloper } = require('../../utils/devHelper');
const { getMaintenanceState, setMaintenance } = require('../../services/maintenanceService');
const { successEmbed, infoEmbed } = require('../../utils/embedBuilder');

module.exports = {
  devOnly: true,
  data: new SlashCommandBuilder()
    .setName('maintenance')
    .setDescription('🔧 Manage global bot maintenance mode (Developer only).')
    .setDefaultMemberPermissions(0)
    .addSubcommand(sub =>
      sub
        .setName('enable')
        .setDescription('Enable global maintenance mode.')
        .addStringOption(opt =>
          opt
            .setName('reason')
            .setDescription('Message shown to users during maintenance.')
            .setRequired(false)
            .setMaxLength(500)
        )
    )
    .addSubcommand(sub =>
      sub
        .setName('disable')
        .setDescription('Disable global maintenance mode.')
    )
    .addSubcommand(sub =>
      sub
        .setName('status')
        .setDescription('Check the current maintenance mode status.')
    ),

  async execute(interaction, client) {
    if (!(await requireDeveloper(interaction, client))) return;

    const sub = interaction.options.getSubcommand();

    if (sub === 'enable') {
      const reason = interaction.options.getString('reason') ||
        'F.R.I.D.A.Y is currently undergoing scheduled maintenance. Please try again later.';
      await setMaintenance(true, reason, interaction.user.id);
      client.user?.setActivity('Maintenance Mode 🔧', { type: ActivityType.Playing });
      return interaction.reply({
        embeds: [successEmbed('Maintenance Enabled', `Global maintenance mode is now **ON**.\n\n**Notice:** ${reason}`)],
        ephemeral: true,
      });
    }

    if (sub === 'disable') {
      await setMaintenance(false, null, interaction.user.id);
      client.user?.setActivity('Bot is on duty 🕒', { type: ActivityType.Watching });
      return interaction.reply({
        embeds: [successEmbed('Maintenance Disabled', 'Global maintenance mode is now **OFF**. Normal command execution resumed.')],
        ephemeral: true,
      });
    }

    const state = await getMaintenanceState();
    return interaction.reply({
      embeds: [
        infoEmbed(
          'Maintenance Status',
          `**Enabled:** ${state.enabled ? '🟢 Yes' : '🔴 No'}\n**Notice:** ${state.reason}`
        ),
      ],
      ephemeral: true,
    });
  },
};
