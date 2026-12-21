const BotConfig = require('../models/BotConfig');

let cachedState = {
  loaded: false,
  enabled: false,
  reason: 'F.R.I.D.A.Y is currently undergoing scheduled maintenance. Please try again later.',
  updatedBy: null,
  updatedAt: null,
};

async function getMaintenanceState() {
  if (!cachedState.loaded) {
    const cfg = await BotConfig.getGlobal();
    cachedState = {
      loaded: true,
      enabled: Boolean(cfg.maintenance?.enabled),
      reason: cfg.maintenance?.reason || cachedState.reason,
      updatedBy: cfg.maintenance?.updatedBy ?? null,
      updatedAt: cfg.maintenance?.updatedAt ?? null,
    };
  }
  return cachedState;
}

async function setMaintenance(enabled, reason, updatedBy) {
  const update = {
    'maintenance.enabled': Boolean(enabled),
    'maintenance.updatedBy': updatedBy,
    'maintenance.updatedAt': new Date(),
  };
  if (reason) {
    update['maintenance.reason'] = reason;
  }

  const cfg = await BotConfig.findOneAndUpdate(
    { key: 'global' },
    { $set: update },
    { upsert: true, new: true }
  );

  cachedState = {
    loaded: true,
    enabled: Boolean(cfg.maintenance?.enabled),
    reason: cfg.maintenance?.reason || cachedState.reason,
    updatedBy: cfg.maintenance?.updatedBy ?? null,
    updatedAt: cfg.maintenance?.updatedAt ?? null,
  };

  return cachedState;
}

module.exports = {
  getMaintenanceState,
  setMaintenance,
};
