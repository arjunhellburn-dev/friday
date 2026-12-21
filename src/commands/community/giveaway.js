const { SlashCommandBuilder, PermissionFlagsBits, ChannelType } = require('discord.js');
const ms = require('ms');
const {
  Giveaway,
  buildGiveawayEmbed,
  buildGiveawayButtons,
  pickWinners,
  endGiveaway,
} = require('../../services/giveawayService');
const { successEmbed, errorEmbed, infoEmbed } = require('../../utils/embedBuilder');
const { toV2MessagePayload } = require('../../utils/v2ComponentBuilder');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('giveaway')
    .setDescription('🎉 Start and manage server giveaways.')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .setDMPermission(false)
    .addSubcommand(sub =>
      sub
        .setName('start')
        .setDescription('Start a new giveaway.')
        .addStringOption(opt => opt.setName('prize').setDescription('What are you giving away?').setRequired(true).setMaxLength(150))
        .addStringOption(opt => opt.setName('duration').setDescription('Duration (e.g. 10m, 2h, 3d).').setRequired(true))
        .addIntegerOption(opt => opt.setName('winners').setDescription('Number of winners (default 1).').setMinValue(1).setMaxValue(20))
        .addChannelOption(opt => opt.setName('channel').setDescription('Channel to host in (defaults to current).').addChannelTypes(ChannelType.GuildText))
    )
    .addSubcommand(sub =>
      sub
        .setName('end')
        .setDescription('End an active giveaway immediately.')
        .addStringOption(opt => opt.setName('message_id').setDescription('Giveaway message ID.').setRequired(true))
    )
    .addSubcommand(sub =>
      sub
        .setName('reroll')
        .setDescription('Reroll winners for an ended giveaway.')
        .addStringOption(opt => opt.setName('message_id').setDescription('Giveaway message ID.').setRequired(true))
    )
    .addSubcommand(sub => sub.setName('list').setDescription('List active giveaways in this server.')),

  async execute(interaction, client) {
    const sub = interaction.options.getSubcommand();

    if (sub === 'start') {
      const prize = interaction.options.getString('prize');
      const rawDuration = interaction.options.getString('duration');
      const winnerCount = interaction.options.getInteger('winners') ?? 1;
      const channel = interaction.options.getChannel('channel') || interaction.channel;

      const durationMs = ms(rawDuration);
      if (!durationMs || durationMs < 10_000) {
        return interaction.reply({
          embeds: [errorEmbed('Invalid Duration', 'Provide a valid duration of at least `10s` (e.g. `10m`, `2h`, `3d`).')],
          ephemeral: true,
        });
      }

      const endsAt = new Date(Date.now() + durationMs);
      const giveaway = new Giveaway({
        guildId: interaction.guildId,
        channelId: channel.id,
        messageId: 'pending',
        hostId: interaction.user.id,
        prize,
        winnerCount,
        endsAt,
      });

      const msg = await channel.send(toV2MessagePayload({
        embeds: [buildGiveawayEmbed(giveaway)],
        components: buildGiveawayButtons(giveaway),
      }));

      giveaway.messageId = msg.id;
      await giveaway.save();

      return interaction.reply({
        embeds: [successEmbed('Giveaway Started', `Giveaway for **${prize}** posted in ${channel}.`)],
        ephemeral: true,
      });
    }

    if (sub === 'end') {
      const messageId = interaction.options.getString('message_id').trim();
      const giveaway = await Giveaway.findOne({ guildId: interaction.guildId, messageId });
      if (!giveaway) {
        return interaction.reply({ embeds: [errorEmbed('Not Found', `No giveaway found for \`${messageId}\`.`)], ephemeral: true });
      }
      if (giveaway.ended) {
        return interaction.reply({ embeds: [errorEmbed('Already Ended', 'That giveaway has already ended.')], ephemeral: true });
      }
      await endGiveaway(giveaway, client);
      return interaction.reply({ embeds: [successEmbed('Giveaway Ended', `Ended giveaway for **${giveaway.prize}**.`)], ephemeral: true });
    }

    if (sub === 'reroll') {
      const messageId = interaction.options.getString('message_id').trim();
      const giveaway = await Giveaway.findOne({ guildId: interaction.guildId, messageId });
      if (!giveaway || !giveaway.ended) {
        return interaction.reply({ embeds: [errorEmbed('Not Found', 'Giveaway not found or has not ended yet.')], ephemeral: true });
      }
      if (giveaway.entries.length === 0) {
        return interaction.reply({ embeds: [errorEmbed('No Entries', 'There are no entries to reroll.')], ephemeral: true });
      }

      const winners = pickWinners(giveaway.entries, giveaway.winnerCount);
      giveaway.winners = winners;
      await giveaway.save();

      const ch = interaction.guild.channels.cache.get(giveaway.channelId);
      if (ch?.isTextBased()) {
        await ch.send(`🎉 **Reroll!** New winner(s) for **${giveaway.prize}**: ${winners.map(id => `<@${id}>`).join(', ')}!`);
      }
      return interaction.reply({ embeds: [successEmbed('Rerolled', `Selected ${winners.length} new winner(s).`)], ephemeral: true });
    }

    if (sub === 'list') {
      const active = await Giveaway.find({ guildId: interaction.guildId, ended: false }).sort({ endsAt: 1 }).lean();
      if (!active.length) {
        return interaction.reply({ embeds: [infoEmbed('Active Giveaways', 'No active giveaways in this server.')], ephemeral: true });
      }
      const lines = active.map(g =>
        `• **${g.prize}** in <#${g.channelId}> (\`${g.messageId}\`) — ${g.entries.length} entries • ends <t:${Math.floor(new Date(g.endsAt).getTime() / 1000)}:R>`
      );
      return interaction.reply({ embeds: [infoEmbed('Active Giveaways', lines.join('\n'))], ephemeral: true });
    }
  },
};
