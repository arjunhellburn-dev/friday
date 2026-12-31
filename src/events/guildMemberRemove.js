const { handleMemberLeave } = require('../services/inviteService');
const { logMemberLeave } = require('../services/auditLogService');

module.exports = {
  name: 'guildMemberRemove',
  once: false,

  async execute(member) {
    await handleMemberLeave(member).catch(() => {});
    await logMemberLeave(member).catch(() => {});
  },
};
