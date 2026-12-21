const snipeMap = new Map();

function recordDelete(message) {
  if (!message || !message.channel || message.author?.bot) return;
  const content = message.content?.trim() || '';
  const attachments = message.attachments?.size
    ? [...message.attachments.values()].map((a) => a.url)
    : [];

  if (!content && attachments.length === 0) return;

  snipeMap.set(message.channel.id, {
    guildId: message.guild?.id || null,
    content: content || '*[Attachment only]*',
    authorTag: message.author?.tag || message.author?.username || 'Unknown User',
    authorId: message.author?.id || null,
    authorAvatar: message.author?.displayAvatarURL?.({ size: 128 }) || null,
    attachments,
    createdAt: message.createdTimestamp || Date.now(),
    deletedAt: Date.now(),
  });
}

function getSnipe(channelId) {
  return snipeMap.get(channelId) || null;
}

module.exports = { snipeMap, recordDelete, getSnipe };
