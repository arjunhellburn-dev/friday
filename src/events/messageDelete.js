const { Events } = require('discord.js');
const GuildSettings = require('../models/GuildSettings');
const snipeService = require('../services/snipeService');
const { captureError } = require('../services/errorLogService');
const { buildV2Card } = require('../utils/v2ComponentBuilder');
const { COLORS } = require('../utils/embedBuilder');

module.exports = {
  name: Events.MessageDelete,
  async execute(message) {
    if (!message.guild || message.author?.bot) return;

    snipeService.recordDelete(message);

    try {
      const gs = await GuildSettings.findOne({ guildId: message.guild.id }).lean();
      if (!gs?.auditLogs?.enabled || !gs.auditLogs.logDeletes || !gs.auditLogs.channelId) return;

      const logChannel =
        message.guild.channels.cache.get(gs.auditLogs.channelId) ||
        (await message.guild.channels.fetch(gs.auditLogs.channelId).catch(() => null));
      if (!logChannel?.isTextBased()) return;

      const content = message.content?.trim()
        ? message.content.slice(0, 1500)
        : '*[No text content / uncached]*';
      const attachLine = message.attachments?.size
        ? `\n**Attachments:** ${[...message.attachments.values()].map((a) => a.name || 'file').join(', ')}`
        : '';

      await logChannel.send(
        buildV2Card({
          accentColor: COLORS.DANGER,
          title: '🗑️ Message Deleted',
          body: [
            `**Author:** ${message.author ? `<@${message.author.id}> (${message.author.tag})` : 'Unknown'}`,
            `**Channel:** <#${message.channel.id}>`,
            `**Content:**\n${content}${attachLine}`,
          ].join('\n'),
          thumbnailUrl: message.author?.displayAvatarURL?.({ size: 128 }) || undefined,
          footerText: `User ID: ${message.author?.id || 'Unknown'} • Message ID: ${message.id}`,
        })
      ).catch((err) => captureError('messageDelete.send', err, { guildId: message.guild.id }));
    } catch (err) {
      captureError('messageDelete', err, { guildId: message.guild?.id });
    }
  },
};
