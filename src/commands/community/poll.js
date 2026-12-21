const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const ms = require('ms');
const { Poll, buildPollEmbed, buildPollButtons, closePoll } = require('../../services/pollService');
const { successEmbed, errorEmbed } = require('../../utils/embedBuilder');
const { toV2MessagePayload } = require('../../utils/v2ComponentBuilder');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('poll')
    .setDescription('📊 Create and manage interactive polls.')
    .setDMPermission(false)
    .addSubcommand(sub =>
      sub
        .setName('create')
        .setDescription('Create a new poll.')
        .addStringOption(opt => opt.setName('question').setDescription('Poll question.').setRequired(true).setMaxLength(200))
        .addStringOption(opt => opt.setName('options').setDescription('Comma-separated options (2 to 10).').setRequired(true).setMaxLength(500))
        .addStringOption(opt => opt.setName('duration').setDescription('Optional duration (e.g. 1h, 1d).').setRequired(false))
        .addBooleanOption(opt => opt.setName('multiple').setDescription('Allow users to select multiple options?').setRequired(false))
    )
    .addSubcommand(sub =>
      sub
        .setName('end')
        .setDescription('End an active poll early (Manage Messages).')
        .addStringOption(opt => opt.setName('message_id').setDescription('Message ID of the poll.').setRequired(true))
    ),

  async execute(interaction, client) {
    const sub = interaction.options.getSubcommand();

    if (sub === 'create') {
      const question = interaction.options.getString('question');
      const rawOptions = interaction.options.getString('options')
        .split(',')
        .map(s => s.trim())
        .filter(Boolean);

      if (rawOptions.length < 2 || rawOptions.length > 10) {
        return interaction.reply({
          embeds: [errorEmbed('Invalid Options', 'Provide between **2** and **10** comma-separated options.')],
          ephemeral: true,
        });
      }

      const rawDuration = interaction.options.getString('duration');
      let endsAt = null;
      if (rawDuration) {
        const parsed = ms(rawDuration);
        if (!parsed || parsed < 10_000) {
          return interaction.reply({
            embeds: [errorEmbed('Invalid Duration', 'Provide a valid duration of at least `10s` (e.g. `30m`, `2h`).')],
            ephemeral: true,
          });
        }
        endsAt = new Date(Date.now() + parsed);
      }

      const allowMultiple = interaction.options.getBoolean('multiple') ?? false;
      const draft = {
        guildId: interaction.guildId,
        channelId: interaction.channelId,
        authorId: interaction.user.id,
        question,
        options: rawOptions.map(label => ({ label: label.slice(0, 75), votes: [] })),
        allowMultiple,
        endsAt,
        ended: false,
        createdAt: new Date(),
      };

      const msg = await interaction.channel.send(toV2MessagePayload({
        embeds: [buildPollEmbed(draft)],
        components: buildPollButtons(draft),
      }));

      await Poll.create({ ...draft, messageId: msg.id });

      return interaction.reply({
        embeds: [successEmbed('Poll Created', `Poll posted in ${interaction.channel}.`)],
        ephemeral: true,
      });
    }

    if (sub === 'end') {
      if (!interaction.member.permissions.has(PermissionFlagsBits.ManageMessages)) {
        return interaction.reply({ embeds: [errorEmbed('Permission Denied', 'Manage Messages permission is required.')], ephemeral: true });
      }
      const messageId = interaction.options.getString('message_id').trim();
      const poll = await Poll.findOne({ guildId: interaction.guildId, messageId });
      if (!poll) {
        return interaction.reply({ embeds: [errorEmbed('Not Found', `No poll found for message \`${messageId}\`.`)], ephemeral: true });
      }
      if (poll.ended) {
        return interaction.reply({ embeds: [errorEmbed('Already Ended', 'This poll has already ended.')], ephemeral: true });
      }

      await closePoll(poll, client);
      return interaction.reply({ embeds: [successEmbed('Poll Ended', 'The poll has been closed.')], ephemeral: true });
    }
  },
};
