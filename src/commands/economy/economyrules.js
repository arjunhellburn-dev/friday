const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const { COLORS } = require('../../utils/embedBuilder');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('economyrules')
    .setDescription('📜 View the F.R.I.D.A.Y Bank Terms & Economy Rules.')
    .setDMPermission(false),

  async execute(interaction) {
    const embed = new EmbedBuilder()
      .setColor(COLORS.PRIMARY)
      .setTitle('📜  F.R.I.D.A.Y Economy Rules & Terms')
      .setDescription(
        '1. **Virtual Currency Only:** Coins have zero real-world monetary value and cannot be exchanged for real money.\n' +
        '2. **No Alt Farming:** Using alternate accounts to farm `/daily` rewards or rig giveaways/games is prohibited.\n' +
        '3. **Fair Play:** Exploiting bugs or spamming commands to gain coins may result in a balance reset.\n' +
        '4. **All Bets Are Final:** Coins wagered in `/coinflip` or `/slot` are non-refundable once spun.\n' +
        '5. **Server Scoped:** Your wallet, bank, and stats are tracked independently per server.'
      )
      .setFooter({ text: 'F.R.I.D.A.Y  •  Bank Terms & Conditions' })
      .setTimestamp();

    return interaction.reply({ embeds: [embed] });
  },
};
