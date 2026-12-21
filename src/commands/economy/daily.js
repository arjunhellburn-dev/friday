const { SlashCommandBuilder } = require('discord.js');
const { claimDaily, formatCoins } = require('../../services/economyService');
const { successEmbed, infoEmbed } = require('../../utils/embedBuilder');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('daily')
    .setDescription('🎁 Claim your daily coins and build a streak!')
    .setDMPermission(false),

  async execute(interaction) {
    const res = await claimDaily(interaction.guildId, interaction.user.id);
    if (!res.ok) {
      const ts = Math.floor(res.nextAt.getTime() / 1000);
      return interaction.reply({
        embeds: [infoEmbed('Daily Already Claimed', `You already claimed your daily reward.\nCome back <t:${ts}:R>!`)],
        ephemeral: true,
      });
    }

    const multNote = res.multiplier > 1 ? ` • 💎 **${res.multiplier}x Premium Boost**` : '';
    return interaction.reply({
      embeds: [
        successEmbed(
          '🎁 Daily Reward Claimed!',
          `You received ${formatCoins(res.reward)}!${res.bonus > 0 ? ` (includes +${res.bonus} streak bonus)` : ''}${multNote}\n` +
          `🔥 **Streak:** ${res.streak} day(s)\n` +
          `👛 **Wallet:** ${formatCoins(res.profile.wallet)}`
        ),
      ],
    });
  },
};
