const Premium = require('../models/Premium');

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

module.exports = {
  grantPremium,
  revokePremium,
  getPremiumInfo,
  isPremium,
};
