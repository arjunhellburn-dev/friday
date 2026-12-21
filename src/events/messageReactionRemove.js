const RoleMenu = require('../models/RoleMenu');
const { handleStarboardReaction } = require('../services/starboardService');

function emojiMatches(reactionEmoji, itemEmoji) {
  if (!itemEmoji) return false;
  return (
    reactionEmoji.toString() === itemEmoji ||
    reactionEmoji.name === itemEmoji ||
    reactionEmoji.id === itemEmoji
  );
}

module.exports = {
  name: 'messageReactionRemove',
  once: false,

  async execute(reaction, user) {
    if (user.bot) return;
    if (reaction.partial) await reaction.fetch().catch(() => {});
    const message = reaction.message.partial
      ? await reaction.message.fetch().catch(() => null)
      : reaction.message;
    if (!message?.guild) return;

    // 1. Reaction Roles
    const menu = await RoleMenu.findOne({
      guildId: message.guild.id,
      messageId: message.id,
      type: 'reaction',
    }).lean();

    if (menu) {
      const match = menu.items.find(item => emojiMatches(reaction.emoji, item.emoji));
      if (match) {
        const member = await message.guild.members.fetch(user.id).catch(() => null);
        const role = message.guild.roles.cache.get(match.roleId);
        if (member && role && message.guild.members.me?.roles.highest.position > role.position) {
          await member.roles.remove(role, 'Reaction role removed').catch(() => {});
        }
      }
    }

    // 2. Starboard
    await handleStarboardReaction(reaction, user).catch(() => {});
  },
};
