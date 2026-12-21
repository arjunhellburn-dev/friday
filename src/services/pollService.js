const { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const Poll = require('../models/Poll');
const { COLORS } = require('../utils/embedBuilder');
const { toV2MessagePayload } = require('../utils/v2ComponentBuilder');

function buildPollEmbed(poll) {
  const totalVotes = poll.options.reduce((sum, opt) => sum + opt.votes.length, 0);

  const lines = poll.options.map((opt, idx) => {
    const count = opt.votes.length;
    const pct = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
    const filled = Math.round(pct / 10);
    const bar = '█'.repeat(filled) + '░'.repeat(10 - filled);
    return `**${idx + 1}. ${opt.label}**\n\`${bar}\` **${pct}%** (${count} vote${count === 1 ? '' : 's'})`;
  });

  const statusLine = poll.ended
    ? '🔒 **Poll Ended**'
    : poll.endsAt
      ? `⏰ Ends <t:${Math.floor(new Date(poll.endsAt).getTime() / 1000)}:R>`
      : '🟢 **Poll Open**';

  return new EmbedBuilder()
    .setColor(poll.ended ? COLORS.DARK : COLORS.PRIMARY)
    .setTitle(`📊  ${poll.question}`)
    .setDescription(`${lines.join('\n\n')}\n\n${statusLine} • Total votes: **${totalVotes}**`)
    .setFooter({ text: `Created by F.R.I.D.A.Y Poll System` })
    .setTimestamp(poll.createdAt || new Date());
}

function buildPollButtons(poll) {
  if (poll.ended) return [];
  const rows = [];
  for (let i = 0; i < poll.options.length; i += 5) {
    const slice = poll.options.slice(i, i + 5);
    const row = new ActionRowBuilder();
    slice.forEach((opt, offset) => {
      const idx = i + offset;
      row.addComponents(
        new ButtonBuilder()
          .setCustomId(`friday_poll_vote_${idx}`)
          .setLabel(`${idx + 1}. ${opt.label}`.slice(0, 80))
          .setStyle(ButtonStyle.Primary)
      );
    });
    rows.push(row);
  }
  return rows;
}

async function closePoll(poll, client) {
  if (poll.ended) return poll;
  poll.ended = true;
  await poll.save();

  const channel = await client.channels.fetch(poll.channelId).catch(() => null);
  if (channel?.isTextBased()) {
    const msg = await channel.messages.fetch(poll.messageId).catch(() => null);
    if (msg) {
      await msg.edit(toV2MessagePayload({ embeds: [buildPollEmbed(poll)], components: [] })).catch(() => {});
    }
  }
  return poll;
}

module.exports = {
  Poll,
  buildPollEmbed,
  buildPollButtons,
  closePoll,
};
