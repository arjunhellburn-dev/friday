const { EmbedBuilder } = require('discord.js');
const GuildSettings = require('../models/GuildSettings');
const StarboardEntry = require('../models/StarboardEntry');
const { COLORS } = require('../utils/embedBuilder');

function matchesEmoji(reactionEmoji, configuredEmoji) {
  return reactionEmoji.name === configuredEmoji || reactionEmoji.toString() === configuredEmoji;
}

async function handleStarboardReaction(reaction, user) {
  if (reaction.partial) await reaction.fetch().catch(() => {});
  const message = reaction.message.partial
    ? await reaction.message.fetch().catch(() => null)
    : reaction.message;
  if (!message?.guild) return;

  const gs = await GuildSettings.findOne({ guildId: message.guild.id }).lean();
  const cfg = gs?.starboard;
  if (!cfg?.enabled || !cfg.channelId) return;
  if (!matchesEmoji(reaction.emoji, cfg.emoji || '⭐')) return;
  if (message.channel.id === cfg.channelId) return;
  if (!cfg.selfStar && user.id === message.author?.id) return;

  const starChannel = message.guild.channels.cache.get(cfg.channelId);
  if (!starChannel?.isTextBased()) return;

  let starCount = reaction.count ?? 0;
  if (!cfg.selfStar && message.author?.id) {
    const users = await reaction.users.fetch().catch(() => null);
    if (users?.has(message.author.id)) {
      starCount = Math.max(0, starCount - 1);
    }
  }

  const existing = await StarboardEntry.findOne({ sourceMessageId: message.id });
  const threshold = cfg.threshold ?? 3;

  if (starCount < threshold) {
    if (existing?.starboardMessageId) {
      const sbMsg = await starChannel.messages.fetch(existing.starboardMessageId).catch(() => null);
      if (sbMsg) await sbMsg.delete().catch(() => {});
      await StarboardEntry.deleteOne({ _id: existing._id });
    }
    return;
  }

  const emoji = cfg.emoji || '⭐';
  const embed = new EmbedBuilder()
    .setColor(COLORS.WARNING)
    .setAuthor({
      name: message.author?.tag || 'Unknown User',
      iconURL: message.author?.displayAvatarURL?.() ?? undefined,
    })
    .setDescription(message.content || '*[No text content]*')
    .addFields({ name: 'Source', value: `[Jump to Message](${message.url})`, inline: true })
    .setTimestamp(message.createdAt);

  const image = message.attachments.find(a => a.contentType?.startsWith('image/'));
  if (image) embed.setImage(image.url);

  const header = `${emoji} **${starCount}** | <#${message.channel.id}>`;

  if (existing?.starboardMessageId) {
    const sbMsg = await starChannel.messages.fetch(existing.starboardMessageId).catch(() => null);
    if (sbMsg) {
      await sbMsg.edit({ content: header, embeds: [embed] }).catch(() => {});
      existing.starCount = starCount;
      await existing.save();
      return;
    }
  }

  const posted = await starChannel.send({ content: header, embeds: [embed] }).catch(() => null);
  if (posted) {
    await StarboardEntry.findOneAndUpdate(
      { sourceMessageId: message.id },
      {
        $set: {
          guildId: message.guild.id,
          sourceChannelId: message.channel.id,
          starboardMessageId: posted.id,
          starCount,
        },
      },
      { upsert: true }
    );
  }
}

module.exports = { handleStarboardReaction };
