const { Events } = require('discord.js');
const { runAutoSetup } = require('../services/securityAutoSetupService');

module.exports = {
  name: Events.GuildCreate,
  once: false,
  async execute(guild) {
    try {
      const result = await runAutoSetup(guild);
      if (result.skipped) {
        console.log(`[GuildCreate] Skipped auto-setup for ${guild.name} (${guild.id}): ${result.reason}`);
      } else {
        console.log(`[GuildCreate] Auto-configured free security for ${guild.name} (${guild.id})`);
      }
    } catch (err) {
      console.error(`[GuildCreate] Auto-setup failed for ${guild?.name || 'unknown'} (${guild?.id || '?'}):`, err);
    }
  },
};
