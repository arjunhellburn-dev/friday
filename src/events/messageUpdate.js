const { Events } = require('discord.js');
const GuildSettings = require('../models/GuildSettings');
const { captureError } = require('../services/errorLogService');
const { buildV2Card } = require('../utils/v2ComponentBuilder');
const { COLORS } = require('../utils/embedBuilder');

module.exports = {
  name: Events.MessageUpdate,
  async execute(oldMessage, newMessage) {
    if (!newMessage.guild) return;

    if (newMessage.partial) {
      await newMessage.fetch().catch(() => null);
    }
    if (!newMessage.author || newMessage.author.bot) return;

    const before = oldMessage?.content ?? null;
    const after = newMessage.content ?? null;
    if (before === after || (!before && !after)) return;

    try {
      const gs = await GuildSettings.findOne({ guildId: newMessage.guild.id }).lean();
      if (!gs?.auditLogs?.enabled || !gs.auditLogs.logEdits || !gs.auditLogs.channelId) return;

      const logChannel =
        newMessage.guild.channels.cache.get(gs.auditLogs.channelId) ||
        (await newMessage.guild.channels.fetch(gs.auditLogs.channelId).catch(() => null));
      if (!logChannel?.isTextBased()) return;

      await logChannel.send(
        buildV2Card({
          accentColor: COLORS.WARNING,
          title: '✏️ Message Edited',
          body: [
            `**Author:** <@${newMessage.author.id}> (${newMessage.author.tag})`,
            `**Channel:** <#${newMessage.channel.id}> ([Jump to Message](${newMessage.url}))`,
            `**Before:**\n${(before || '*[Uncached]*').slice(0, 700)}`,
            `**After:**\n${(after || '*[Empty]*').slice(0, 700)}`,
          ].join('\n'),
          thumbnailUrl: newMessage.author.displayAvatarURL({ size: 128 }),
          footerText: `User ID: ${newMessage.author.id} • Message ID: ${newMessage.id}`,
        })
      ).catch((err) => captureError('messageUpdate.send', err, { guildId: newMessage.guild.id }));
    } catch (err) {
      captureError('messageUpdate', err, { guildId: newMessage.guild?.id });
    }
  },
};
