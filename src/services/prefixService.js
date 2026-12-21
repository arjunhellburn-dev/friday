const GuildSettings = require('../models/GuildSettings');
const config = require('../config');

const DEFAULT_PREFIX = config.defaultPrefix || '!';
const prefixCache = new Map();

async function getPrefix(guildId) {
  if (!guildId) return DEFAULT_PREFIX;
  if (prefixCache.has(guildId)) return prefixCache.get(guildId);

  const gs = await GuildSettings.findOne({ guildId }).select('prefix').lean().catch(() => null);
  const prefix = gs?.prefix || DEFAULT_PREFIX;
  prefixCache.set(guildId, prefix);
  return prefix;
}

async function setPrefix(guildId, newPrefix) {
  const clean = newPrefix.trim();
  await GuildSettings.findOneAndUpdate(
    { guildId },
    { $set: { prefix: clean } },
    { upsert: true }
  );
  prefixCache.set(guildId, clean);
  return clean;
}

module.exports = {
  DEFAULT_PREFIX,
  getPrefix,
  setPrefix,
};
