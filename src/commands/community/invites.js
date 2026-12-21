const { SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { getLeaderboard } = require('../../services/inviteService');
const { COLORS } = require('../../utils/embedBuilder');

const PAGE_SIZE = 10;

async function buildInviteLeaderboardPayload(guild, page = 0) {
  const entries = await getLeaderboard(guild.id, 100);
  const totalPages = Math.max(1, Math.ceil(entries.length / PAGE_SIZE));
  const safePage = Math.max(0, Math.min(page, totalPages - 1));
  const slice = entries.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);

  const lines = slice.map((e, i) => {
    const rank = safePage * PAGE_SIZE + i + 1;
    const medal = rank === 1 ? '🥇' : rank === 2 ? '🥈' : rank === 3 ? '🥉' : `**#${rank}**`;
    return `${medal} <@${e.userId}> — **${e.total}** invites (\`${e.regular}\` reg • \`${e.left}\` left • \`${e.bonus}\` bonus)`;
  });

  const embed = new EmbedBuilder()
    .setColor(COLORS.PRIMARY)
    .setTitle(`🏆  Invite Leaderboard — ${guild.name}`)
    .setDescription(lines.join('\n') || 'No invite data recorded yet.')
    .setFooter({ text: `Page ${safePage + 1} of ${totalPages} • F.R.I.D.A.Y` })
    .setTimestamp();

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`friday_page_invites_${safePage - 1}`)
      .setLabel('◀ Prev')
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(safePage <= 0),
    new ButtonBuilder()
      .setCustomId(`friday_page_invites_${safePage + 1}`)
      .setLabel('Next ▶')
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(safePage >= totalPages - 1)
  );

  return { embeds: [embed], components: [row] };
}

module.exports = {
  buildInviteLeaderboardPayload,
  data: new SlashCommandBuilder()
    .setName('invites')
    .setDescription('🏆 View the server invite leaderboard.')
    .setDMPermission(false)
    .addIntegerOption(opt => opt.setName('page').setDescription('Page number (1-based).').setMinValue(1)),

  async execute(interaction) {
    const page = (interaction.options.getInteger('page') ?? 1) - 1;
    const payload = await buildInviteLeaderboardPayload(interaction.guild, page);
    return interaction.reply(payload);
  },
};
