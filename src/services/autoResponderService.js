const AutoResponder = require('../models/AutoResponder');
const { buildV2Card } = require('../utils/v2ComponentBuilder');

const triggerCooldowns = new Map();

function matchesTrigger(content, trigger, matchType) {
  const text = content.toLowerCase();
  const needle = trigger.toLowerCase();
  if (matchType === 'exact') return text === needle;
  if (matchType === 'startsWith') return text.startsWith(needle);
  return text.includes(needle);
}

async function handleAutoResponder(message) {
  if (!message.guild || message.author.bot || !message.content) return;

  const rules = await AutoResponder.find({ guildId: message.guild.id, enabled: true }).lean().catch(() => []);
  if (rules.length === 0) return;

  const content = message.content.trim();
  const now = Date.now();

  for (const rule of rules) {
    if (!matchesTrigger(content, rule.trigger, rule.matchType)) continue;

    const cdKey = `${message.guild.id}:${rule._id}`;
    const lastAt = triggerCooldowns.get(cdKey) || 0;
    if (now - lastAt < (rule.cooldownSeconds ?? 10) * 1000) return;
    triggerCooldowns.set(cdKey, now);

    const formatted = rule.response
      .replaceAll('{user}', `<@${message.author.id}>`)
      .replaceAll('{user.name}', message.member?.displayName || message.author.username)
      .replaceAll('{server}', message.guild.name);

    if (rule.useV2 !== false) {
      await message.reply({
        ...buildV2Card({
          body: formatted,
          footerText: `${message.guild.name}  •  Autoresponder`,
        }),
        allowedMentions: { repliedUser: false, users: [message.author.id] },
      }).catch(() => {});
    } else {
      await message.reply({
        content: formatted,
        allowedMentions: { repliedUser: false, users: [message.author.id] },
      }).catch(() => {});
    }
    return;
  }
}

module.exports = {
  matchesTrigger,
  handleAutoResponder,
};
