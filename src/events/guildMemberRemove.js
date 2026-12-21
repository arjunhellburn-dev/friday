const { handleMemberLeave } = require('../services/inviteService');

module.exports = {
  name: 'guildMemberRemove',
  once: false,

  async execute(member) {
    await handleMemberLeave(member).catch(() => {});
  },
};
