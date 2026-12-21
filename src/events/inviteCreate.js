const { cacheGuildInvites } = require('../services/inviteService');

module.exports = {
  name: 'inviteCreate',
  once: false,

  async execute(invite, client) {
    if (invite.guild) {
      await cacheGuildInvites(invite.guild, client).catch(() => {});
    }
  },
};
