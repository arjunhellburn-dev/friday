const { ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const Premium = require('../models/Premium');
const config = require('../config');
const { buildV2Card } = require('../utils/v2ComponentBuilder');

async function grantPremium({ targetId, targetType = 'guild', tier = 'pro', grantedBy, expiresAt = null, notes = null }) {
  return Premium.findOneAndUpdate(
    { targetId },
    {
      $set: {
        targetId,
        targetType,
        tier,
        grantedBy,
        expiresAt,
        active: true,
        notes,
      },
    },
    { upsert: true, new: true }
  );
}

async function revokePremium(targetId) {
  return Premium.findOneAndUpdate(
    { targetId },
    { $set: { active: false } },
    { new: true }
  );
}

async function getPremiumInfo(targetId) {
  if (!targetId) return null;
  const doc = await Premium.findOne({ targetId, active: true });
  if (!doc) return null;

  if (doc.expiresAt && doc.expiresAt.getTime() <= Date.now()) {
    doc.active = false;
    await doc.save().catch(() => {});
    return null;
  }

  return doc;
}

async function isPremium(targetId) {
  const info = await getPremiumInfo(targetId);
  return Boolean(info);
}

/**
 * Returns the effective feature limits for a guild based on its tier.
 */
async function getGuildLimits(guildId) {
  const info = await getPremiumInfo(guildId);
  const active = Boolean(info);
  const tier = info?.tier || 'free';

  return {
    isPremium: active,
    tier,
    expiresAt: info?.expiresAt ?? null,
    maxRolePanels: active ? 999 : 2,
    maxTicketCategories: active ? 10 : 1,
    maxAutoRoles: active ? 25 : 1,
    maxEmbedTemplates: active ? 999 : 2,
    dailyMultiplier: active ? (tier === 'basic' ? 1.5 : 2) : 1,
  };
}

function buildUpgradePayload(featureLabel) {
  const actionRows = [];
  if (config.supportGuildLink) {
    actionRows.push(
      new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setLabel('Get F.R.I.D.A.Y Premium')
          .setEmoji(config.emoji.premium || '💎')
          .setStyle(ButtonStyle.Link)
          .setURL(config.supportGuildLink)
      )
    );
  }

  return buildV2Card({
    title: `${config.emoji.premium || '💎'} Premium Feature`,
    body:
      `**${featureLabel}** requires **F.R.I.D.A.Y Premium** on this server.\n\n` +
      `Run \`/premium perks\` to see everything included in Premium!`,
    footerText: 'F.R.I.D.A.Y  •  Premium System',
    actionRows,
    ephemeral: true,
  });
}

/**
 * Checks if `featureKey` is gated in `config.premiumCmds`.
 * If gated and the guild is not Premium, sends an ephemeral upgrade card and returns false.
 */
async function requirePremium(interaction, featureKey, featureLabel) {
  if (!config.premiumCmds?.[featureKey]) return true;
  const active = await isPremium(interaction.guildId);
  if (active) return true;

  await interaction.reply(buildUpgradePayload(featureLabel));
  return false;
}

module.exports = {
  grantPremium,
  revokePremium,
  getPremiumInfo,
  isPremium,
  getGuildLimits,
  buildUpgradePayload,
  requirePremium,
};
