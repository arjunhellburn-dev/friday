const { SlashCommandBuilder, PermissionFlagsBits, ChannelType } = require('discord.js');
const GuildSettings = require('../../models/GuildSettings');
const {
  Suggestion,
  buildSuggestionEmbed,
  buildSuggestionButtons,
} = require('../../services/suggestionService');
const { successEmbed, errorEmbed } = require('../../utils/embedBuilder');
const { toV2MessagePayload } = require('../../utils/v2ComponentBuilder');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('suggest')
    .setDescription('💡 Submit and manage server suggestions.')
    .setDMPermission(false)
    .addSubcommand(sub =>
      sub
        .setName('submit')
        .setDescription('Submit a new suggestion.')
        .addStringOption(opt => opt.setName('idea').setDescription('Your suggestion.').setRequired(true).setMaxLength(1500))
    )
    .addSubcommand(sub =>
      sub
        .setName('setup')
        .setDescription('Set the suggestions channel (Admin only).')
        .addChannelOption(opt =>
          opt.setName('channel').setDescription('Channel for suggestions.').addChannelTypes(ChannelType.GuildText).setRequired(true)
        )
    )
    .addSubcommand(sub =>
      sub
        .setName('approve')
        .setDescription('Approve a suggestion (Manage Server).')
        .addIntegerOption(opt => opt.setName('id').setDescription('Suggestion ID.').setRequired(true))
        .addStringOption(opt => opt.setName('reason').setDescription('Optional staff note.').setRequired(false).setMaxLength(500))
    )
    .addSubcommand(sub =>
      sub
        .setName('deny')
        .setDescription('Deny a suggestion (Manage Server).')
        .addIntegerOption(opt => opt.setName('id').setDescription('Suggestion ID.').setRequired(true))
        .addStringOption(opt => opt.setName('reason').setDescription('Optional staff note.').setRequired(false).setMaxLength(500))
    )
    .addSubcommand(sub =>
      sub
        .setName('consider')
        .setDescription('Mark a suggestion as under consideration (Manage Server).')
        .addIntegerOption(opt => opt.setName('id').setDescription('Suggestion ID.').setRequired(true))
        .addStringOption(opt => opt.setName('reason').setDescription('Optional staff note.').setRequired(false).setMaxLength(500))
    ),

  async execute(interaction, client) {
    const sub = interaction.options.getSubcommand();

    if (sub === 'setup') {
      if (!interaction.member.permissions.has(PermissionFlagsBits.Administrator)) {
        return interaction.reply({ embeds: [errorEmbed('Permission Denied', 'Administrator permission is required.')], ephemeral: true });
      }
      const channel = interaction.options.getChannel('channel');
      await GuildSettings.findOneAndUpdate(
        { guildId: interaction.guildId },
        { $set: { 'suggestions.enabled': true, 'suggestions.channelId': channel.id } },
        { upsert: true }
      );
      return interaction.reply({ embeds: [successEmbed('Suggestions Configured', `Suggestions will be posted in ${channel}.`)], ephemeral: true });
    }

    if (sub === 'submit') {
      const gs = await GuildSettings.forGuild(interaction.guildId);
      if (!gs.suggestions?.enabled || !gs.suggestions.channelId) {
        return interaction.reply({ embeds: [errorEmbed('Not Configured', 'Suggestions are not set up yet. Ask an admin to run `/suggest setup`.')], ephemeral: true });
      }

      const channel = interaction.guild.channels.cache.get(gs.suggestions.channelId);
      if (!channel?.isTextBased()) {
        return interaction.reply({ embeds: [errorEmbed('Channel Missing', 'The configured suggestions channel no longer exists.')], ephemeral: true });
      }

      const idea = interaction.options.getString('idea');
      const updatedGs = await GuildSettings.findOneAndUpdate(
        { guildId: interaction.guildId },
        { $inc: { 'suggestions.count': 1 } },
        { new: true }
      );
      const suggestionId = updatedGs.suggestions.count;

      const draft = {
        guildId: interaction.guildId,
        suggestionId,
        channelId: channel.id,
        authorId: interaction.user.id,
        content: idea,
        status: 'pending',
        upvotes: [],
        downvotes: [],
        createdAt: new Date(),
      };

      const msg = await channel.send(toV2MessagePayload({
        embeds: [buildSuggestionEmbed(draft, interaction.user)],
        components: buildSuggestionButtons(draft),
      }));

      await Suggestion.create({ ...draft, messageId: msg.id });

      return interaction.reply({
        embeds: [successEmbed('Suggestion Submitted', `Your suggestion **#${suggestionId}** was posted in ${channel}.`)],
        ephemeral: true,
      });
    }

    // Staff review subcommands
    if (!interaction.member.permissions.has(PermissionFlagsBits.ManageGuild)) {
      return interaction.reply({ embeds: [errorEmbed('Permission Denied', 'Manage Server permission is required.')], ephemeral: true });
    }

    const id = interaction.options.getInteger('id');
    const reason = interaction.options.getString('reason') || null;
    const statusMap = { approve: 'approved', deny: 'denied', consider: 'considered' };

    const suggestion = await Suggestion.findOne({ guildId: interaction.guildId, suggestionId: id });
    if (!suggestion) {
      return interaction.reply({ embeds: [errorEmbed('Not Found', `Suggestion #${id} not found.`)], ephemeral: true });
    }

    suggestion.status = statusMap[sub];
    suggestion.staffId = interaction.user.id;
    suggestion.staffReason = reason;
    await suggestion.save();

    const ch = interaction.guild.channels.cache.get(suggestion.channelId);
    const msg = ch ? await ch.messages.fetch(suggestion.messageId).catch(() => null) : null;
    if (msg) {
      const author = await client.users.fetch(suggestion.authorId).catch(() => null);
      await msg.edit(toV2MessagePayload({
        embeds: [buildSuggestionEmbed(suggestion, author)],
        components: buildSuggestionButtons(suggestion),
      })).catch(() => {});
    }

    return interaction.reply({
      embeds: [successEmbed('Suggestion Updated', `Suggestion **#${id}** marked as **${suggestion.status}**.`)],
      ephemeral: true,
    });
  },
};
