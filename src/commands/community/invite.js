const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const { getUserInviteStats } = require('../../services/inviteService');
const { COLORS } = require('../../utils/embedBuilder');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('invite')
    .setDescription('📨 View invite statistics for yourself or another member.')
    .setDMPermission(false)
    .addUserOption(opt =>
      opt.setName('user').setDescription('Member to check (defaults to you).').setRequired(false)
    ),

  async execute(interaction) {
    const target = interaction.options.getUser('user') || interaction.user;
    const stats = await getUserInviteStats(interaction.guildId, target.id);

    const embed = new EmbedBuilder()
      .setColor(COLORS.PRIMARY)
      .setTitle(`📨  Invite Stats — ${target.tag}`)
      .setThumbnail(target.displayAvatarURL({ size: 128 }))
      .addFields(
        { name: '✨ Total Invites', value: `**${stats.total}**`, inline: true },
        { name: '✅ Regular', value: `${stats.regular}`, inline: true },
        { name: '🚪 Left', value: `${stats.left}`, inline: true },
        { name: '⚠️ Fake (<7d)', value: `${stats.fake}`, inline: true },
        { name: '🎁 Bonus', value: `${stats.bonus}`, inline: true },
        { name: '👤 Invited By', value: stats.invitedBy ? `<@${stats.invitedBy}>` : 'Unknown / Vanity', inline: true }
      )
      .setFooter({ text: 'F.R.I.D.A.Y  •  Invite Tracker' })
      .setTimestamp();

    return interaction.reply({ embeds: [embed] });
  },
};
