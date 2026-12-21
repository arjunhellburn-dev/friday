const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const { getOrCreateProfile, formatCoins } = require('../../services/economyService');
const ChatCount = require('../../models/ChatCount');
const { COLORS } = require('../../utils/embedBuilder');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('profile')
    .setDescription('👤 Create or view your economy profile and stats.')
    .setDMPermission(false)
    .addUserOption(opt => opt.setName('user').setDescription('Member to view (defaults to you).')),

  async execute(interaction) {
    const target = interaction.options.getUser('user') || interaction.user;
    const profile = await getOrCreateProfile(interaction.guildId, target.id);
    const chatDoc = await ChatCount.findOne({ guildId: interaction.guildId, userId: target.id }).lean();

    const netWorth = profile.wallet + profile.bank;
    const embed = new EmbedBuilder()
      .setColor(COLORS.PRIMARY)
      .setTitle(`👤  Economy Profile — ${target.tag}`)
      .setThumbnail(target.displayAvatarURL({ size: 128 }))
      .addFields(
        { name: '👛 Wallet', value: formatCoins(profile.wallet), inline: true },
        { name: '🏦 Bank', value: formatCoins(profile.bank), inline: true },
        { name: '💎 Net Worth', value: formatCoins(netWorth), inline: true },
        { name: '🔥 Daily Streak', value: `${profile.dailyStreak} day(s)`, inline: true },
        { name: '🎮 Games Played', value: `${profile.gamesPlayed}`, inline: true },
        { name: '💬 Messages Sent', value: `${chatDoc?.count ?? 0}`, inline: true },
        { name: '📈 Total Won', value: formatCoins(profile.totalWon), inline: true },
        { name: '📉 Total Lost', value: formatCoins(profile.totalLost), inline: true }
      )
      .setFooter({ text: 'F.R.I.D.A.Y  •  Economy System' })
      .setTimestamp();

    return interaction.reply({ embeds: [embed] });
  },
};
