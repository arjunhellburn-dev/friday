const { handleVoiceStateUpdate } = require('../services/joinToCreateService');

module.exports = {
  name: 'voiceStateUpdate',
  once: false,

  async execute(oldState, newState) {
    await handleVoiceStateUpdate(oldState, newState).catch(() => {});
  },
};
