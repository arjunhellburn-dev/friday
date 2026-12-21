const EconomyProfile = require('../models/EconomyProfile');
const config = require('../config');
const { getGuildLimits } = require('./premiumService');

const CURRENCY_EMOJI = config.emoji.coin;
const CURRENCY_NAME = 'Coins';
const DAILY_BASE = 250;
const DAILY_STREAK_BONUS = 50;
const DAILY_COOLDOWN_MS = 22 * 60 * 60 * 1000; // 22 hours

function formatCoins(amount) {
  return `${CURRENCY_EMOJI} **${Number(amount || 0).toLocaleString()}** ${CURRENCY_NAME}`;
}

async function getOrCreateProfile(guildId, userId) {
  return EconomyProfile.findOneAndUpdate(
    { guildId, userId },
    { $setOnInsert: { guildId, userId } },
    { upsert: true, new: true }
  );
}

async function addWallet(guildId, userId, delta) {
  const profile = await getOrCreateProfile(guildId, userId);
  profile.wallet = Math.max(0, profile.wallet + delta);
  await profile.save();
  return profile;
}

async function claimDaily(guildId, userId) {
  const profile = await getOrCreateProfile(guildId, userId);
  const now = Date.now();

  if (profile.lastDailyAt) {
    const elapsed = now - new Date(profile.lastDailyAt).getTime();
    if (elapsed < DAILY_COOLDOWN_MS) {
      const nextAt = new Date(new Date(profile.lastDailyAt).getTime() + DAILY_COOLDOWN_MS);
      return { ok: false, nextAt, profile };
    }
    // Reset streak if > 48 hours since last claim
    if (elapsed > 48 * 60 * 60 * 1000) {
      profile.dailyStreak = 0;
    }
  }

  profile.dailyStreak += 1;
  const bonus = Math.min(profile.dailyStreak - 1, 10) * DAILY_STREAK_BONUS;
  const limits = config.premiumCmds?.dailyMultiplier ? await getGuildLimits(guildId) : { dailyMultiplier: 1 };
  const reward = Math.floor((DAILY_BASE + bonus) * limits.dailyMultiplier);

  profile.wallet += reward;
  profile.lastDailyAt = new Date(now);
  await profile.save();

  return { ok: true, reward, bonus, streak: profile.dailyStreak, multiplier: limits.dailyMultiplier, profile };
}

async function transferCoins(guildId, fromId, toId, amount) {
  if (fromId === toId) return { error: 'You cannot transfer coins to yourself.' };
  if (amount <= 0) return { error: 'Transfer amount must be greater than `0`.' };

  const sender = await getOrCreateProfile(guildId, fromId);
  if (sender.wallet < amount) {
    return { error: `Insufficient wallet balance. You have ${formatCoins(sender.wallet)}.` };
  }

  const receiver = await getOrCreateProfile(guildId, toId);
  sender.wallet -= amount;
  receiver.wallet += amount;
  await sender.save();
  await receiver.save();

  return { sender, receiver, amount };
}

module.exports = {
  CURRENCY_EMOJI,
  CURRENCY_NAME,
  DAILY_BASE,
  DAILY_STREAK_BONUS,
  formatCoins,
  getOrCreateProfile,
  addWallet,
  claimDaily,
  transferCoins,
};

