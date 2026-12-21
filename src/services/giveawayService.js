const { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const Giveaway = require('../models/Giveaway');
const { COLORS } = require('../utils/embedBuilder');
const { toV2MessagePayload } = require('../utils/v2ComponentBuilder');

function buildGiveawayEmbed(giveaway) {
  const endsTs = Math.floor(new Date(giveaway.endsAt).getTime() / 1000);
  const embed = new EmbedBuilder()
    .setColor(giveaway.ended ? COLORS.DARK : COLORS.SUCCESS)
    .setTitle(`🎉  ${giveaway.prize}`)
    .setFooter({ text: `F.R.I.D.A.Y  •  Giveaway System` })
    .setTimestamp(giveaway.endsAt);

  if (giveaway.ended) {
    const winnerText = giveaway.winners.length > 0
      ? giveaway.winners.map(id => `<@${id}>`).join(', ')
      : 'No valid entries';
    embed.setDescription(
      `🏆 **Winner(s):** ${winnerText}\n` +
      `👥 **Total Entries:** ${giveaway.entries.length}\n` +
      `🎁 **Hosted by:** <@${giveaway.hostId}>`
    );
  } else {
    embed.setDescription(
      `Click **Enter Giveaway** below to participate!\n\n` +
      `⏰ **Ends:** <t:${endsTs}:R> (<t:${endsTs}:F>)\n` +
      `🏆 **Winners:** ${giveaway.winnerCount}\n` +
      `👥 **Entries:** ${giveaway.entries.length}\n` +
      `🎁 **Hosted by:** <@${giveaway.hostId}>`
    );
  }

  return embed;
}

function buildGiveawayButtons(giveaway) {
  if (giveaway.ended) return [];
  return [
    new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`friday_giveaway_enter_${giveaway._id}`)
        .setLabel(`Enter Giveaway (${giveaway.entries.length})`)
        .setEmoji('🎉')
        .setStyle(ButtonStyle.Success)
    ),
  ];
}

function pickWinners(entries, count) {
  const pool = [...entries];
  const winners = [];
  const limit = Math.min(count, pool.length);
  for (let i = 0; i < limit; i++) {
    const idx = Math.floor(Math.random() * pool.length);
    winners.push(pool.splice(idx, 1)[0]);
  }
  return winners;
}

async function endGiveaway(giveaway, client) {
  if (giveaway.ended) return giveaway;
  const winners = pickWinners(giveaway.entries, giveaway.winnerCount);
  giveaway.winners = winners;
  giveaway.ended = true;
  await giveaway.save();

  const channel = await client.channels.fetch(giveaway.channelId).catch(() => null);
  if (channel?.isTextBased()) {
    const msg = await channel.messages.fetch(giveaway.messageId).catch(() => null);
    if (msg) {
      await msg.edit(toV2MessagePayload({ embeds: [buildGiveawayEmbed(giveaway)], components: [] })).catch(() => {});
    }
    if (winners.length > 0) {
      await channel.send(
        `🎉 Congratulations ${winners.map(id => `<@${id}>`).join(', ')}! You won **${giveaway.prize}**!`
      ).catch(() => {});
    } else {
      await channel.send(`🎉 Giveaway for **${giveaway.prize}** ended with no valid entries.`).catch(() => {});
    }
  }

  return giveaway;
}

module.exports = {
  Giveaway,
  buildGiveawayEmbed,
  buildGiveawayButtons,
  pickWinners,
  endGiveaway,
};
