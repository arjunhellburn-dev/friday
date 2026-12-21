const GuildSettings = require('../models/GuildSettings');

const brandingCache = new Map();

const DEFAULT_BRANDING = {
  logoUrl: null,
  bannerUrl: null,
  accentColor: '#5865F2',
  footerText: 'F.R.I.D.A.Y',
};

async function getGuildBranding(guildId) {
  if (!guildId) return { ...DEFAULT_BRANDING };
  if (brandingCache.has(guildId)) return brandingCache.get(guildId);

  const gs = await GuildSettings.findOne({ guildId }).lean().catch(() => null);
  const b = {
    logoUrl: gs?.branding?.logoUrl ?? null,
    bannerUrl: gs?.branding?.bannerUrl ?? null,
    accentColor: gs?.branding?.accentColor || DEFAULT_BRANDING.accentColor,
    footerText: gs?.branding?.footerText || DEFAULT_BRANDING.footerText,
  };
  brandingCache.set(guildId, b);
  return b;
}

async function updateGuildBranding(guildId, patch) {
  const setObj = {};
  for (const [k, v] of Object.entries(patch)) {
    setObj[`branding.${k}`] = v;
  }

  const gs = await GuildSettings.findOneAndUpdate(
    { guildId },
    { $set: setObj },
    { upsert: true, new: true }
  );

  const b = {
    logoUrl: gs.branding?.logoUrl ?? null,
    bannerUrl: gs.branding?.bannerUrl ?? null,
    accentColor: gs.branding?.accentColor || DEFAULT_BRANDING.accentColor,
    footerText: gs.branding?.footerText || DEFAULT_BRANDING.footerText,
  };
  brandingCache.set(guildId, b);
  return b;
}

function invalidateBranding(guildId) {
  brandingCache.delete(guildId);
}

module.exports = {
  DEFAULT_BRANDING,
  getGuildBranding,
  updateGuildBranding,
  invalidateBranding,
};
