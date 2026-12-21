const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const { getOrCreateProfile, formatCoins } = require('../../services/economyService');
const { COLORS, errorEmbed } = require('../../utils/embedBuilder');

const SYMBOLS = ['🍒', '🍋', '🍇', '🍉', '🔔', '💎', '7️⃣'];

function spinReel() {
  return SYMBOLS[Math.floor(Math.random() * SYMBOLS.length)];
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('slot')
    .setDescription('🎰 Spin the slot machine and win up to 5x your bet!')
    .setDMPermission(false)
    .addIntegerOption(opt => opt.setName('bet').setDescription('Amount to bet.').setMinValue(10).setRequired(true)),

  async execute(interaction) {
    const bet = interaction.options.getInteger('bet');
    const profile = await getOrCreateProfile(interaction.guildId, interaction.user.id);

    if (profile.wallet < bet) {
      return interaction.reply({
        embeds: [errorEmbed('Insufficient Funds', `You only have ${formatCoins(profile.wallet)} in your wallet.`)],
        ephemeral: true,
      });
    }

    const r1 = spinReel();
    const r2 = spinReel();
    const r3 = spinReel();

    let multiplier = 0;
    if (r1 === r2 && r2 === r3) {
      multiplier = r1 === '7️⃣' ? 5 : r1 === '💎' ? 4 : 3;
    } else if (r1 === r2 || r2 === r3 || r1 === r3) {
      multiplier = 1.5;
    }

    const payout = Math.floor(bet * multiplier);
    const net = payout - bet;

    profile.gamesPlayed += 1;
    profile.wallet += net;
    if (net >= 0) profile.totalWon += net;
    else profile.totalLost += Math.abs(net);
    await profile.save();

    const won = net > 0;
    const embed = new EmbedBuilder()
      .setColor(won ? COLORS.SUCCESS : COLORS.DANGER)
      .setTitle('🎰  F.R.I.D.A.Y Slots')
      .setDescription(
        `╔════════════╗\n` +
        `║  ${r1} │ ${r2} │ ${r3}  ║\n` +
        `╚════════════╝\n\n` +
        (won
          ? `🎉 **JACKPOT (${multiplier}x)!** You won ${formatCoins(payout)} (net +${net})!`
          : `💥 No match — you lost ${formatCoins(bet)}.`)
      )
      .addFields({ name: '👛 New Wallet', value: formatCoins(profile.wallet), inline: true })
      .setFooter({ text: 'F.R.I.D.A.Y  •  Economy Games' })
      .setTimestamp();

    return interaction.reply({ embeds: [embed] });
  },
};
