const GuildSettings = require('../models/GuildSettings');

const chatChannelCache = new Map();

async function getChatChannel(guildId) {
  if (chatChannelCache.has(guildId)) return chatChannelCache.get(guildId);
  const gs = await GuildSettings.findOne({ guildId }).select('chatChannelId').lean().catch(() => null);
  const id = gs?.chatChannelId ?? null;
  chatChannelCache.set(guildId, id);
  return id;
}

function setChatChannelCache(guildId, channelId) {
  chatChannelCache.set(guildId, channelId ?? null);
}

function safeMath(expr) {
  const cleaned = expr.replace(/\s+/g, '');
  if (!/^[0-9+\-*/().%]+$/.test(cleaned) || cleaned.length > 40) return null;
  try {
    const val = Function(`"use strict"; return (${cleaned});`)();
    if (typeof val === 'number' && Number.isFinite(val)) return val;
  } catch {
    return null;
  }
  return null;
}

function generateLocalReply(text, message) {
  const lower = text.toLowerCase();

  // Simple math expressions
  const mathMatch = text.match(/^(?:what is|calc|calculate)?\s*([0-9+\-*/().%\s]+)\??$/i);
  if (mathMatch && /[+\-*/%]/.test(mathMatch[1])) {
    const ans = safeMath(mathMatch[1]);
    if (ans !== null) return `That equals **${ans}**.`;
  }

  if (/^(hi|hello|hey|yo|sup|hola|namaste)\b/i.test(lower)) {
    const greetings = [
      `Hey ${message.member?.displayName || message.author.username}! Systems are online — how can I help?`,
      `Hello <@${message.author.id}>! Ready when you are.`,
      `Hey there! Need something, or just saying hi?`,
    ];
    return greetings[Math.floor(Math.random() * greetings.length)];
  }

  if (lower.includes('who are you') || lower.includes('your name')) {
    return "I'm **F.R.I.D.A.Y** — Fully Responsive Intelligent Discord Assistant for You.";
  }

  if (lower.includes('how are you')) {
    return `Operating at peak efficiency! Ping is **${message.client.ws.ping} ms**. How are you doing?`;
  }

  if (lower.includes('time') || lower.includes('date')) {
    return `Current server timestamp is <t:${Math.floor(Date.now() / 1000)}:F>.`;
  }

  if (lower.includes('joke')) {
    const jokes = [
      'Why do programmers prefer dark mode? Because light attracts bugs.',
      'I told my server a UDP joke… I am not sure if it got it.',
      'There are 10 types of people in the world: those who understand binary and those who do not.',
    ];
    return jokes[Math.floor(Math.random() * jokes.length)];
  }

  if (lower.includes('help')) {
    return 'Run `/help` anytime to browse all my commands by category!';
  }

  const fallbacks = [
    `Interesting point, ${message.member?.displayName || message.author.username}! Tell me more.`,
    'I hear you! Anything else on your mind?',
    'Noted! You can also use `/help` if you want to explore my server tools or games.',
    'Haha, fair enough! How is your day going?',
  ];
  return fallbacks[Math.floor(Math.random() * fallbacks.length)];
}

async function handleMessage(message) {
  if (!message.guild || message.author?.bot) return;
  const chatChannelId = await getChatChannel(message.guild.id);
  if (!chatChannelId || message.channel.id !== chatChannelId) return;

  const text = message.content?.trim();
  if (!text) return;

  await message.channel.sendTyping().catch(() => {});
  const reply = generateLocalReply(text, message);
  await message.reply({ content: reply, allowedMentions: { repliedUser: false } }).catch(() => {});
}

module.exports = {
  getChatChannel,
  setChatChannelCache,
  handleMessage,
};

