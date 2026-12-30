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
const levelingService      = require('../services/levelingService');
const reviveService        = require('../services/reviveService');
const autoResponderService = require('../services/autoResponderService');
const bumpService          = require('../services/bumpService');
const staffActivityService = require('../services/staffActivityService');
const ChatCount            = require('../models/ChatCount');
const GuildSettings        = require('../models/GuildSettings');
const StickyMessage        = require('../models/StickyMessage');
const { buildV2Card }      = require('../utils/v2ComponentBuilder');
const { COLORS }           = require('../utils/embedBuilder');
const { afkMap }           = require('../commands/utility/afk');

async function handleAFK(message) {
  if (!message.guild || message.author.bot) return;

  const authorKey = `${message.guild.id}:${message.author.id}`;
  if (afkMap.has(authorKey)) {
    const entry = afkMap.get(authorKey);
    afkMap.delete(authorKey);
    const sinceTs = Math.floor(entry.since / 1000);
    await message.reply({
      ...buildV2Card({
        accentColor: COLORS.SUCCESS,
        title: 'AFK Removed',
        body: `Welcome back, <@${message.author.id}>! Your AFK status has been cleared (was AFK <t:${sinceTs}:R>).`,
      }),
      allowedMentions: { repliedUser: false },
    }).catch(() => {});
  }

  if (message.mentions.users.size > 0) {
    const afkLines = [];
    for (const [, user] of message.mentions.users) {
      if (user.bot || user.id === message.author.id) continue;
      const entry = afkMap.get(`${message.guild.id}:${user.id}`);
      if (entry) {
        const sinceTs = Math.floor(entry.since / 1000);
        afkLines.push(`**<@${user.id}>** is AFK (<t:${sinceTs}:R>): ${entry.reason}`);
        if (afkLines.length >= 3) break;
      }
    }
    if (afkLines.length > 0) {
      await message.reply({
        ...buildV2Card({
          accentColor: COLORS.INFO,
          title: 'User is AFK',
          body: afkLines.join('\n'),
        }),
        allowedMentions: { repliedUser: false },
      }).catch(() => {});
    }
  }
}

const stickyCooldowns = new Map();

async function handleStickyMessage(message) {
  const sticky = await StickyMessage.findOne({ channelId: message.channel.id, enabled: true });
  if (!sticky) return;

  const now = Date.now();
  const lastAt = stickyCooldowns.get(message.channel.id) || 0;
  if (now - lastAt < 10_000) return; // 10s debounce
  stickyCooldowns.set(message.channel.id, now);

  if (sticky.lastMessageId) {
    const oldMsg = await message.channel.messages.fetch(sticky.lastMessageId).catch(() => null);
    if (oldMsg) await oldMsg.delete().catch(() => {});
  }

  const sent = await message.channel.send(buildV2Card({
    title: sticky.title || '📌 Sticky Note',
    body: sticky.content,
    footerText: 'F.R.I.D.A.Y  •  Sticky Message',
  })).catch(() => null);

  if (sent) {
    sticky.lastMessageId = sent.id;
    await sticky.save().catch(() => {});
  }
}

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

    // Detect Disboard bump completions before filtering out bot messages.
    if (message.author?.id === bumpService.DISBOARD_BOT_ID) {
      await bumpService.handleDisboardMessage(message).catch(() => {});
      return;
    }

    // Bots (including this bot itself) are never subject to automod.
    if (message.author?.bot) return;

    // Run all message-scanning systems, prefix router, chat count, leveling, autoresponder, and chatbot concurrently.
    await Promise.allSettled([
      antiSpamService.handleMessage(message, client),
      wordBlacklistService.handleMessage(message, client),
      antiLinkService.handleMessage(message, client),
      prefixHandler.handleMessage(message, client),
      trackChatCount(message),
      staffActivityService.trackStaffMessage(message),
      levelingService.awardMessageXp(message),
      reviveService.trackReviveActivity(message),
      autoResponderService.handleAutoResponder(message),
      guessGameService.handleGuessMessage(message),
      chatBotService.handleMessage(message),
      handleStickyMessage(message),
      handleAFK(message),
    ]);
  },
};