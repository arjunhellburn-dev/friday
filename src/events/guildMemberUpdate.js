const { handleMemberBoost } = require('../services/boostService');

module.exports = {
  name: 'guildMemberUpdate',
  once: false,

  async execute(oldMember, newMember) {
    if (!oldMember?.premiumSince && newMember?.premiumSince) {
      await handleMemberBoost(newMember).catch(() => {});
    }
  },
};
