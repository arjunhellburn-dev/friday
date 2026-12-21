// ─────────────────────────────────────────────────────────────
//  src/events/messageCreate.js  —  Message Event Handler
//
//  This event fires for EVERY message sent in any guild the bot
//  is in.  On large servers this can be hundreds of messages per
//  second, so the overriding priority here is PERFORMANCE.
//
//  Architecture: every message-scanning protection system is
//  registered in the Promise.allSettled call below.  They run
//  concurrently — none of them depends on another's result —
//  and a crash in one service is isolated and cannot prevent the
//  others from running (that's what allSettled vs all gives us).
//  Each service maintains its own in-memory settings cache so
//  this event handler itself does zero database work per message.
//
//  To add a new message-scanning system in the future, import
//  its service here and add one line to the allSettled array.
// ─────────────────────────────────────────────────────────────

const antiSpamService      = require('../services/antiSpamService');
const wordBlacklistService = require('../services/wordBlacklistService');
const antiLinkService      = require('../services/antiLinkService');
const prefixHandler        = require('../handlers/prefixHandler');
const chatBotService       = require('../services/chatBotService');
const guessGameService     = require('../services/guessGameService');
const ChatCount            = require('../models/ChatCount');
const GuildSettings        = require('../models/GuildSettings');

async function trackChatCount(message) {
  const gs = await GuildSettings.findOne({ guildId: message.guild.id }).select('chatCountEnabled').lean().catch(() => null);
  if (gs && gs.chatCountEnabled === false) return;
  await ChatCount.findOneAndUpdate(
    { guildId: message.guild.id, userId: message.author.id },
    { $inc: { count: 1 }, $set: { lastMessageAt: new Date() } },
    { upsert: true }
  ).catch(() => {});
}

module.exports = {
  name:  'messageCreate',
  once:  false,

  async execute(message, client) {
    // Absolute earliest exit — DMs have no guild context and
    // no service operates in DMs.
    if (!message.guild) return;

    // Bots (including this bot itself) are never subject to automod.
    if (message.author?.bot) return;

    // Run all message-scanning systems, prefix router, chat count, guess game, and chatbot concurrently.
    await Promise.allSettled([
      antiSpamService.handleMessage(message, client),
      wordBlacklistService.handleMessage(message, client),
      antiLinkService.handleMessage(message, client),
      prefixHandler.handleMessage(message, client),
      trackChatCount(message),
      guessGameService.handleGuessMessage(message),
      chatBotService.handleMessage(message),
    ]);
  },
};