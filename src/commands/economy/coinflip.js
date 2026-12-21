const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const { getOrCreateProfile, formatCoins } = require('../../services/economyService');
const { COLORS, errorEmbed } = require('../../utils/embedBuilder');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('coinflip')
    .setDescription('🪙 Flip a coin and bet coins on Heads or Tails!')
    .setDMPermission(false)
    .addIntegerOption(opt => opt.setName('bet').setDescription('Amount to bet.').setMinValue(10).setRequired(true))
    .addStringOption(opt =>
      opt
        .setName('side')
        .setDescription('Choose Heads or Tails.')
        .setRequired(true)
        .addChoices({ name: 'Heads', value: 'heads' }, { name: 'Tails', value: 'tails' })
    ),

  async execute(interaction) {
    const bet = interaction.options.getInteger('bet');
    const choice = interaction.options.getString('side');
    const profile = await getOrCreateProfile(interaction.guildId, interaction.user.id);

    if (profile.wallet < bet) {
      return interaction.reply({
        embeds: [errorEmbed('Insufficient Funds', `You only have ${formatCoins(profile.wallet)} in your wallet.`)],
        ephemeral: true,
      });
    }

    const result = Math.random() < 0.5 ? 'heads' : 'tails';
    const won = result === choice;

    profile.gamesPlayed += 1;
    if (won) {
      profile.wallet += bet;
      profile.totalWon += bet;
    } else {
      profile.wallet -= bet;
      profile.totalLost += bet;
    }
    await profile.save();

    const embed = new EmbedBuilder()
      .setColor(won ? COLORS.SUCCESS : COLORS.DANGER)
      .setTitle(`🪙  Coinflip — ${result.toUpperCase()}!`)
      .setDescription(
        won
          ? `🎉 You picked **${choice}** and **WON** ${formatCoins(bet)}!`
          : `💥 You picked **${choice}** and **LOST** ${formatCoins(bet)}.`
      )
      .addFields({ name: '👛 New Wallet', value: formatCoins(profile.wallet), inline: true })
      .setFooter({ text: 'F.R.I.D.A.Y  •  Economy Games' })
      .setTimestamp();

    return interaction.reply({ embeds: [embed] });
  },
};
