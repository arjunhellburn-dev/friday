const { SlashCommandBuilder } = require('discord.js');
const { transferCoins, formatCoins } = require('../../services/economyService');
const { successEmbed, errorEmbed } = require('../../utils/embedBuilder');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('transfer')
    .setDescription('💸 Transfer coins from your wallet to another member.')
    .setDMPermission(false)
    .addUserOption(opt => opt.setName('user').setDescription('Recipient member.').setRequired(true))
    .addIntegerOption(opt => opt.setName('amount').setDescription('Amount of coins to send.').setMinValue(1).setRequired(true)),

  async execute(interaction) {
    const target = interaction.options.getUser('user');
    const amount = interaction.options.getInteger('amount');

    if (target.bot) {
      return interaction.reply({ embeds: [errorEmbed('Invalid Recipient', 'You cannot transfer coins to a bot.')], ephemeral: true });
    }

    const res = await transferCoins(interaction.guildId, interaction.user.id, target.id, amount);
    if (res.error) {
      return interaction.reply({ embeds: [errorEmbed('Transfer Failed', res.error)], ephemeral: true });
    }

    return interaction.reply({
      embeds: [
        successEmbed(
          '💸 Transfer Complete',
          `<@${interaction.user.id}> sent ${formatCoins(amount)} to ${target}!\n**Your Wallet:** ${formatCoins(res.sender.wallet)}`
        ),
      ],
    });
  },
};
