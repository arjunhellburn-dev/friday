const { SlashCommandBuilder } = require('discord.js');
const ms = require('ms');
const Reminder = require('../../models/Reminder');
const { successEmbed, errorEmbed, infoEmbed } = require('../../utils/embedBuilder');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('reminder')
    .setDescription('⏰ Create, view, or cancel scheduled personal reminders.')
    .setDMPermission(false)
    .addSubcommand(sub =>
      sub
        .setName('set')
        .setDescription('Schedule a new reminder.')
        .addStringOption(opt => opt.setName('time').setDescription('When to remind you (e.g. 10m, 2h, 1d).').setRequired(true))
        .addStringOption(opt => opt.setName('message').setDescription('What to remind you about.').setRequired(true).setMaxLength(500))
    )
    .addSubcommand(sub => sub.setName('list').setDescription('List your pending reminders.'))
    .addSubcommand(sub =>
      sub
        .setName('cancel')
        .setDescription('Cancel a pending reminder by its ID.')
        .addStringOption(opt => opt.setName('id').setDescription('Reminder ID from /reminder list.').setRequired(true))
    ),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();

    if (sub === 'set') {
      const rawTime = interaction.options.getString('time');
      const message = interaction.options.getString('message');
      const delay = ms(rawTime);

      if (!delay || delay < 10_000 || delay > 365 * 24 * 60 * 60 * 1000) {
        return interaction.reply({
          embeds: [errorEmbed('Invalid Time', 'Provide a valid duration between `10s` and `365d` (e.g. `15m`, `2h`, `3d`).')],
          ephemeral: true,
        });
      }

      const remindAt = new Date(Date.now() + delay);
      await Reminder.create({
        guildId: interaction.guildId,
        channelId: interaction.channelId,
        userId: interaction.user.id,
        message,
        remindAt,
      });

      const ts = Math.floor(remindAt.getTime() / 1000);
      return interaction.reply({
        embeds: [successEmbed('⏰ Reminder Scheduled', `I'll remind you <t:${ts}:R> (<t:${ts}:F>):\n> ${message}`)],
        ephemeral: true,
      });
    }

    if (sub === 'list') {
      const list = await Reminder.find({ userId: interaction.user.id, sent: false }).sort({ remindAt: 1 }).limit(15).lean();
      if (!list.length) {
        return interaction.reply({ embeds: [infoEmbed('Reminders', 'You have no pending reminders.')], ephemeral: true });
      }
      const lines = list.map(r => `• \`${r._id}\` — <t:${Math.floor(new Date(r.remindAt).getTime() / 1000)}:R>: ${r.message.slice(0, 80)}`);
      return interaction.reply({ embeds: [infoEmbed('⏰ Your Pending Reminders', lines.join('\n'))], ephemeral: true });
    }

    if (sub === 'cancel') {
      const id = interaction.options.getString('id').trim();
      const deleted = await Reminder.findOneAndDelete({ _id: id, userId: interaction.user.id, sent: false }).catch(() => null);
      if (!deleted) {
        return interaction.reply({ embeds: [errorEmbed('Not Found', 'Could not find a pending reminder with that ID.')], ephemeral: true });
      }
      return interaction.reply({ embeds: [successEmbed('Reminder Cancelled', 'Your reminder has been cancelled.')], ephemeral: true });
    }
  },
};
