const chalk = require('chalk');
const { handleVoiceStateUpdate } = require('../services/joinToCreateService');
const { handleStaffVoiceUpdate } = require('../services/staffActivityService');
const { captureError } = require('../services/errorLogService');

module.exports = {
  name: 'voiceStateUpdate',
  once: false,

  async execute(oldState, newState) {
    try {
      await handleVoiceStateUpdate(oldState, newState);
      await handleStaffVoiceUpdate(oldState, newState);
    } catch (err) {
      console.error(chalk.red('  ✖  voiceStateUpdate error:'), err);
      captureError('voiceStateUpdate', err, {
        guildId: newState.guild?.id || oldState.guild?.id,
        userId: newState.id || oldState.id,
      });
    }
  },
};
