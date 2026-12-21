const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const { getOrCreateProfile, formatCoins } = require('../../services/economyService');
const { COLORS, successEmbed, errorEmbed } = require('../../utils/embedBuilder');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('cash')
    .setDescription('💰 Check your balance, deposit to bank, or withdraw coins.')
    .setDMPermission(false)
    .addSubcommand(sub =>
      sub
        .setName('balance')
        .setDescription('Check your wallet and bank balance.')
        .addUserOption(opt => opt.setName('user').setDescription('Optional user to check.'))
    )
    .addSubcommand(sub =>
      sub
        .setName('deposit')
        .setDescription('Deposit coins from your wallet into your bank.')
        .addIntegerOption(opt => opt.setName('amount').setDescription('Amount to deposit.').setMinValue(1).setRequired(true))
    )
    .addSubcommand(sub =>
      sub
        .setName('withdraw')
        .setDescription('Withdraw coins from your bank into your wallet.')
        .addIntegerOption(opt => opt.setName('amount').setDescription('Amount to withdraw.').setMinValue(1).setRequired(true))
    ),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();

    if (sub === 'balance') {
      const target = interaction.options.getUser('user') || interaction.user;
      const profile = await getOrCreateProfile(interaction.guildId, target.id);
      const embed = new EmbedBuilder()
        .setColor(COLORS.SUCCESS)
        .setTitle(`💰  ${target.username}'s Balance`)
        .addFields(
          { name: '👛 Wallet', value: formatCoins(profile.wallet), inline: true },
          { name: '🏦 Bank', value: formatCoins(profile.bank), inline: true },
          { name: '💎 Total', value: formatCoins(profile.wallet + profile.bank), inline: true }
        )
        .setFooter({ text: 'F.R.I.D.A.Y  •  Economy System' })
        .setTimestamp();
      return interaction.reply({ embeds: [embed] });
    }

    const amount = interaction.options.getInteger('amount');
    const profile = await getOrCreateProfile(interaction.guildId, interaction.user.id);

    if (sub === 'deposit') {
      if (profile.wallet < amount) {
        return interaction.reply({
          embeds: [errorEmbed('Insufficient Wallet', `You only have ${formatCoins(profile.wallet)} in your wallet.`)],
          ephemeral: true,
        });
      }
      profile.wallet -= amount;
      profile.bank += amount;
      await profile.save();
      return interaction.reply({
        embeds: [successEmbed('Deposited', `Deposited ${formatCoins(amount)} into your bank.\n**New Bank:** ${formatCoins(profile.bank)}`)],
      });
    }

    if (sub === 'withdraw') {
      if (profile.bank < amount) {
        return interaction.reply({
          embeds: [errorEmbed('Insufficient Bank', `You only have ${formatCoins(profile.bank)} in your bank.`)],
          ephemeral: true,
        });
      }
      profile.bank -= amount;
      profile.wallet += amount;
      await profile.save();
      return interaction.reply({
        embeds: [successEmbed('Withdrawn', `Withdrew ${formatCoins(amount)} to your wallet.\n**New Wallet:** ${formatCoins(profile.wallet)}`)],
      });
    }
  },
};
