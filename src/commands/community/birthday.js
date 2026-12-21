const { SlashCommandBuilder, PermissionFlagsBits, ChannelType } = require('discord.js');
const Birthday = require('../../models/Birthday');
const GuildSettings = require('../../models/GuildSettings');
const { successEmbed, errorEmbed, infoEmbed } = require('../../utils/embedBuilder');

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

module.exports = {
  data: new SlashCommandBuilder()
    .setName('birthday')
    .setDescription('🎂 Set and view server birthdays.')
    .setDMPermission(false)
    .addSubcommand(sub =>
      sub
        .setName('set')
        .setDescription('Set your birthday.')
        .addIntegerOption(opt => opt.setName('month').setDescription('Birth month (1-12).').setMinValue(1).setMaxValue(12).setRequired(true))
        .addIntegerOption(opt => opt.setName('day').setDescription('Birth day (1-31).').setMinValue(1).setMaxValue(31).setRequired(true))
        .addIntegerOption(opt => opt.setName('year').setDescription('Optional birth year.').setMinValue(1920).setMaxValue(2025))
    )
    .addSubcommand(sub => sub.setName('remove').setDescription('Remove your saved birthday.'))
    .addSubcommand(sub =>
      sub
        .setName('view')
        .setDescription('View your or another member\'s birthday.')
        .addUserOption(opt => opt.setName('user').setDescription('Member to check.'))
    )
    .addSubcommand(sub => sub.setName('upcoming').setDescription('List upcoming birthdays in this server.'))
    .addSubcommand(sub =>
      sub
        .setName('setup')
        .setDescription('Configure birthday announcement channel & role (Admin only).')
        .addChannelOption(opt => opt.setName('channel').setDescription('Announcement channel.').addChannelTypes(ChannelType.GuildText).setRequired(true))
        .addRoleOption(opt => opt.setName('role').setDescription('Optional birthday role.').setRequired(false))
    ),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();

    if (sub === 'setup') {
      if (!interaction.member.permissions.has(PermissionFlagsBits.Administrator)) {
        return interaction.reply({ embeds: [errorEmbed('Permission Denied', 'Administrator permission is required.')], ephemeral: true });
      }
      const channel = interaction.options.getChannel('channel');
      const role = interaction.options.getRole('role');

      await GuildSettings.findOneAndUpdate(
        { guildId: interaction.guildId },
        {
          $set: {
            'birthdays.enabled': true,
            'birthdays.channelId': channel.id,
            'birthdays.roleId': role?.id ?? null,
          },
        },
        { upsert: true }
      );

      return interaction.reply({
        embeds: [successEmbed('Birthday System Configured', `**Channel:** ${channel}\n**Role:** ${role ?? 'None'}`)],
        ephemeral: true,
      });
    }

    if (sub === 'set') {
      const month = interaction.options.getInteger('month');
      const day = interaction.options.getInteger('day');
      const year = interaction.options.getInteger('year') ?? null;

      await Birthday.findOneAndUpdate(
        { guildId: interaction.guildId, userId: interaction.user.id },
        { $set: { month, day, year } },
        { upsert: true }
      );

      return interaction.reply({
        embeds: [successEmbed('Birthday Saved', `Your birthday is set to **${MONTHS[month - 1]} ${day}**${year ? `, ${year}` : ''}.`)],
        ephemeral: true,
      });
    }

    if (sub === 'remove') {
      await Birthday.deleteOne({ guildId: interaction.guildId, userId: interaction.user.id });
      return interaction.reply({ embeds: [successEmbed('Birthday Removed', 'Your birthday has been removed.')], ephemeral: true });
    }

    if (sub === 'view') {
      const user = interaction.options.getUser('user') || interaction.user;
      const doc = await Birthday.findOne({ guildId: interaction.guildId, userId: user.id }).lean();
      if (!doc) {
        return interaction.reply({ embeds: [infoEmbed('Birthday', `${user} has not set a birthday yet.`)], ephemeral: true });
      }
      return interaction.reply({
        embeds: [infoEmbed('Birthday', `${user}'s birthday is **${MONTHS[doc.month - 1]} ${doc.day}**${doc.year ? `, ${doc.year}` : ''}.`)],
      });
    }

    if (sub === 'upcoming') {
      const all = await Birthday.find({ guildId: interaction.guildId }).lean();
      if (!all.length) {
        return interaction.reply({ embeds: [infoEmbed('Upcoming Birthdays', 'No birthdays have been set in this server yet.')], ephemeral: true });
      }
      const now = new Date();
      const sorted = all
        .map(b => {
          const next = new Date(now.getFullYear(), b.month - 1, b.day);
          if (next < new Date(now.getFullYear(), now.getMonth(), now.getDate())) {
            next.setFullYear(now.getFullYear() + 1);
          }
          return { ...b, next };
        })
        .sort((a, b) => a.next - b.next)
        .slice(0, 15);

      const lines = sorted.map(b => `• <@${b.userId}> — **${MONTHS[b.month - 1]} ${b.day}**`);
      return interaction.reply({ embeds: [infoEmbed('🎂 Upcoming Birthdays', lines.join('\n'))] });
    }
  },
};
