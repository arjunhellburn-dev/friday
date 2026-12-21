const { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const Suggestion = require('../models/Suggestion');
const { COLORS } = require('../utils/embedBuilder');

const STATUS_META = {
  pending:    { label: 'Pending Review', color: COLORS.PRIMARY, emoji: '💡' },
  approved:   { label: 'Approved',       color: COLORS.SUCCESS, emoji: '✅' },
  denied:     { label: 'Denied',         color: COLORS.DANGER,  emoji: '❌' },
  considered: { label: 'Under Consideration', color: COLORS.WARNING, emoji: '🤔' },
};

function buildSuggestionEmbed(suggestion, author) {
  const meta = STATUS_META[suggestion.status] || STATUS_META.pending;
  const embed = new EmbedBuilder()
    .setColor(meta.color)
    .setTitle(`${meta.emoji}  Suggestion #${suggestion.suggestionId} — ${meta.label}`)
    .setDescription(suggestion.content)
    .addFields(
      { name: '👍 Upvotes', value: `${suggestion.upvotes.length}`, inline: true },
      { name: '👎 Downvotes', value: `${suggestion.downvotes.length}`, inline: true },
      { name: 'Author', value: `<@${suggestion.authorId}>`, inline: true }
    )
    .setFooter({ text: `Suggestion #${suggestion.suggestionId} • F.R.I.D.A.Y` })
    .setTimestamp(suggestion.createdAt || new Date());

  if (author?.displayAvatarURL) {
    embed.setThumbnail(author.displayAvatarURL({ size: 64 }));
  }
  if (suggestion.staffReason) {
    embed.addFields({ name: 'Staff Note', value: suggestion.staffReason, inline: false });
  }
  return embed;
}

function buildSuggestionButtons(suggestion) {
  return [
    new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`friday_suggest_up_${suggestion.suggestionId}`)
        .setLabel(`Upvote (${suggestion.upvotes.length})`)
        .setEmoji('👍')
        .setStyle(ButtonStyle.Success),
      new ButtonBuilder()
        .setCustomId(`friday_suggest_down_${suggestion.suggestionId}`)
        .setLabel(`Downvote (${suggestion.downvotes.length})`)
        .setEmoji('👎')
        .setStyle(ButtonStyle.Danger)
    ),
  ];
}

module.exports = {
  Suggestion,
  buildSuggestionEmbed,
  buildSuggestionButtons,
};
