const { cacheGuildInvites } = require('../services/inviteService');

module.exports = {
  name: 'inviteDelete',
  once: false,

  async execute(invite, client) {
    if (invite.guild) {
      await cacheGuildInvites(invite.guild, client).catch(() => {});
    }
  },
};
