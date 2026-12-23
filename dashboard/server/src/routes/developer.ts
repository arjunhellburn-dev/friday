import { Router } from 'express';
import {
  AuthenticatedRequest,
  requireAuth,
  requireDeveloper,
} from '../middleware/auth';
import { env } from '../config/env';
import { isDbConnected } from '../db/connection';
import { BotConfig } from '../models/BotConfig';
import { Premium } from '../models/Premium';
import { ErrorLog } from '../models/ErrorLog';
import { fetchApplicationOwnerIds } from '../services/discordApi';
import {
  demoBotConfig,
  demoErrorLogs,
  demoPremiumRecords,
} from '../services/demoStore';

const router = Router();
router.use(requireAuth, requireDeveloper);

router.get('/status', async (req: AuthenticatedRequest, res) => {
  const ownerIds = await fetchApplicationOwnerIds();

  if (req.session!.isDemo || !isDbConnected()) {
    res.json({
      botConfig: demoBotConfig,
      premiumRecords: demoPremiumRecords,
      errorLogs: demoErrorLogs,
      access: {
        ownerIds,
        envDeveloperIds: env.developerIds,
        dynamicDeveloperIds: demoBotConfig.developerIds,
      },
      telemetry: {
        uptimeSec: Math.floor(process.uptime()),
        memoryMb: Math.round(process.memoryUsage().rss / 1024 / 1024),
        dbConnected: isDbConnected(),
        mode: 'DEMO',
      },
    });
    return;
  }

  try {
    const [botConfig, premiumRecords, errorLogs] = await Promise.all([
      BotConfig.findOneAndUpdate(
        { key: 'global' },
        { $setOnInsert: { key: 'global' } },
        { upsert: true, new: true }
      ).lean(),
      Premium.find({ active: true }).sort({ createdAt: -1 }).lean(),
      ErrorLog.find().sort({ createdAt: -1 }).limit(50).lean(),
    ]);

    res.json({
      botConfig,
      premiumRecords,
      errorLogs,
      access: {
        ownerIds,
        envDeveloperIds: env.developerIds,
        dynamicDeveloperIds:
          (botConfig as { developerIds?: string[] } | null)?.developerIds ?? [],
      },
      telemetry: {
        uptimeSec: Math.floor(process.uptime()),
        memoryMb: Math.round(process.memoryUsage().rss / 1024 / 1024),
        dbConnected: true,
        mode: 'LIVE',
      },
    });
  } catch (err) {
    console.error('[Developer] Status error:', err);
    res.status(500).json({ error: 'Failed to load developer telemetry' });
  }
});

router.patch('/maintenance', async (req: AuthenticatedRequest, res) => {
  const { enabled, reason } = req.body as { enabled: boolean; reason?: string };

  if (req.session!.isDemo || !isDbConnected()) {
    demoBotConfig.maintenance.enabled = Boolean(enabled);
    if (reason) demoBotConfig.maintenance.reason = reason;
    demoBotConfig.maintenance.updatedBy = req.session!.userId;
    demoBotConfig.maintenance.updatedAt = new Date().toISOString();
    res.json({ botConfig: demoBotConfig });
    return;
  }

  try {
    const updated = await BotConfig.findOneAndUpdate(
      { key: 'global' },
      {
        $set: {
          'maintenance.enabled': Boolean(enabled),
          ...(reason ? { 'maintenance.reason': reason } : {}),
          'maintenance.updatedBy': req.session!.userId,
          'maintenance.updatedAt': new Date(),
        },
      },
      { upsert: true, new: true }
    ).lean();
    res.json({ botConfig: updated });
  } catch (err) {
    console.error('[Developer] Maintenance error:', err);
    res.status(500).json({ error: 'Failed to update maintenance mode' });
  }
});

router.post('/premium', async (req: AuthenticatedRequest, res) => {
  const { targetId, tier, notes } = req.body as {
    targetId: string;
    tier: 'basic' | 'pro' | 'lifetime';
    notes?: string;
  };
  if (!targetId) {
    res.status(400).json({ error: 'targetId is required' });
    return;
  }

  if (req.session!.isDemo || !isDbConnected()) {
    const existing = demoPremiumRecords.find((r) => r.targetId === targetId);
    if (existing) {
      existing.tier = tier;
      existing.active = true;
      existing.notes = notes ?? existing.notes;
      res.json({ record: existing });
      return;
    }
    const created = {
      targetId,
      targetType: 'guild' as const,
      tier,
      grantedBy: req.session!.userId,
      expiresAt: null,
      active: true,
      notes: notes ?? 'Granted via Dashboard',
    };
    demoPremiumRecords.unshift(created);
    res.json({ record: created });
    return;
  }

  try {
    const record = await Premium.findOneAndUpdate(
      { targetId },
      {
        $set: {
          targetId,
          targetType: 'guild',
          tier: tier || 'pro',
          grantedBy: req.session!.userId,
          active: true,
          notes: notes ?? null,
        },
      },
      { upsert: true, new: true }
    ).lean();
    res.json({ record });
  } catch (err) {
    console.error('[Developer] Grant premium error:', err);
    res.status(500).json({ error: 'Failed to grant premium' });
  }
});

router.delete('/premium/:targetId', async (req: AuthenticatedRequest, res) => {
  const targetId = String(req.params.targetId);

  if (req.session!.isDemo || !isDbConnected()) {
    const idx = demoPremiumRecords.findIndex((r) => r.targetId === targetId);
    if (idx !== -1) demoPremiumRecords.splice(idx, 1);
    res.json({ ok: true });
    return;
  }

  try {
    await Premium.findOneAndUpdate({ targetId }, { $set: { active: false } });
    res.json({ ok: true });
  } catch (err) {
    console.error('[Developer] Revoke premium error:', err);
    res.status(500).json({ error: 'Failed to revoke premium' });
  }
});

router.post('/developers', async (req: AuthenticatedRequest, res) => {
  const { userId } = req.body as { userId?: string };
  const cleanId = (userId || '').trim();
  if (!cleanId) {
    res.status(400).json({ error: 'Discord User ID is required' });
    return;
  }

  if (req.session!.isDemo || !isDbConnected()) {
    if (!demoBotConfig.developerIds.includes(cleanId)) {
      demoBotConfig.developerIds.push(cleanId);
    }
    res.json({ dynamicDeveloperIds: demoBotConfig.developerIds });
    return;
  }

  try {
    const updated = (await BotConfig.findOneAndUpdate(
      { key: 'global' },
      { $addToSet: { developerIds: cleanId } },
      { upsert: true, new: true }
    ).lean()) as { developerIds?: string[] } | null;
    res.json({ dynamicDeveloperIds: updated?.developerIds ?? [] });
  } catch (err) {
    console.error('[Developer] Add developer error:', err);
    res.status(500).json({ error: 'Failed to add developer' });
  }
});

router.delete('/developers/:userId', async (req: AuthenticatedRequest, res) => {
  const userId = String(req.params.userId);

  if (req.session!.isDemo || !isDbConnected()) {
    demoBotConfig.developerIds = demoBotConfig.developerIds.filter((id) => id !== userId);
    res.json({ dynamicDeveloperIds: demoBotConfig.developerIds });
    return;
  }

  try {
    const updated = (await BotConfig.findOneAndUpdate(
      { key: 'global' },
      { $pull: { developerIds: userId } },
      { new: true }
    ).lean()) as { developerIds?: string[] } | null;
    res.json({ dynamicDeveloperIds: updated?.developerIds ?? [] });
  } catch (err) {
    console.error('[Developer] Remove developer error:', err);
    res.status(500).json({ error: 'Failed to remove developer' });
  }
});

router.delete('/errors', async (req: AuthenticatedRequest, res) => {
  if (req.session!.isDemo || !isDbConnected()) {
    demoErrorLogs.length = 0;
    res.json({ ok: true });
    return;
  }

  try {
    await ErrorLog.deleteMany({});
    res.json({ ok: true });
  } catch (err) {
    console.error('[Developer] Clear errors failed:', err);
    res.status(500).json({ error: 'Failed to clear error logs' });
  }
});

export default router;
