const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { startGame, stopGame } = require('../../services/guessGameService');
const { formatCoins } = require('../../services/economyService');
const { successEmbed, errorEmbed } = require('../../utils/embedBuilder');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('guessthenumber')
    .setDescription('🔢 Start or stop a Guess the Number game in this channel.')
    .setDMPermission(false)
    .addSubcommand(sub =>
      sub
        .setName('start')
        .setDescription('Start a number guessing game.')
        .addIntegerOption(opt => opt.setName('min').setDescription('Minimum number (default 1).').setMinValue(1).setMaxValue(100000))
        .addIntegerOption(opt => opt.setName('max').setDescription('Maximum number (default 100).').setMinValue(2).setMaxValue(100000))
        .addIntegerOption(opt => opt.setName('reward').setDescription('Coin reward for winner (default 150, 0 = no reward).').setMinValue(0).setMaxValue(50000))
    )
    .addSubcommand(sub => sub.setName('stop').setDescription('Stop the active guessing game (Manage Messages).')),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();

    if (sub === 'stop') {
      if (!interaction.member.permissions.has(PermissionFlagsBits.ManageMessages)) {
        return interaction.reply({ embeds: [errorEmbed('Permission Denied', 'You need `Manage Messages` permission.')], ephemeral: true });
      }
      const stopped = stopGame(interaction.channelId);
      if (!stopped) {
        return interaction.reply({ embeds: [errorEmbed('No Active Game', 'There is no guessing game running in this channel.')], ephemeral: true });
      }
      return interaction.reply({
        embeds: [successEmbed('Game Stopped', `The game was stopped. The number was **${stopped.target}**.`)],
      });
    }

    const min = interaction.options.getInteger('min') ?? 1;
    const max = interaction.options.getInteger('max') ?? 100;
    const reward = interaction.options.getInteger('reward') ?? 150;

    if (min >= max) {
      return interaction.reply({ embeds: [errorEmbed('Invalid Range', '`min` must be smaller than `max`.')], ephemeral: true });
    }

    const res = startGame(interaction.channelId, { min, max, reward, startedBy: interaction.user.id });
    if (res.error) {
      return interaction.reply({ embeds: [errorEmbed('Game Already Running', res.error)], ephemeral: true });
    }

    const rewardText = reward > 0 ? `\n🏆 **Prize:** ${formatCoins(reward)}` : '';
    return interaction.reply({
      embeds: [
        successEmbed(
          '🔢 Guess the Number Started!',
          `I'm thinking of a number between **${min}** and **${max}**.\nType your guesses in chat!${rewardText}`
        ),
      ],
    });
  },
};
