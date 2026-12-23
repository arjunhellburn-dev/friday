import { Router } from 'express';
import { AuthenticatedRequest, requireAuth } from '../middleware/auth';
import { isDbConnected } from '../db/connection';
import { ProtectionSettings } from '../models/ProtectionSettings';
import { getOrCreateDemoProtection } from '../services/demoStore';

const router = Router();
router.use(requireAuth);

router.get('/:guildId/protection', async (req: AuthenticatedRequest, res) => {
  const guildId = String(req.params.guildId);

  if (req.session!.isDemo || !isDbConnected()) {
    res.json({ protection: getOrCreateDemoProtection(guildId) });
    return;
  }

  try {
    const protection = await ProtectionSettings.findOneAndUpdate(
      { guildId },
      { $setOnInsert: { guildId } },
      { upsert: true, new: true }
    ).lean();
    res.json({ protection });
  } catch (err) {
    console.error('[Protection] Get error:', err);
    res.status(500).json({ error: 'Failed to load protection settings' });
  }
});

router.patch('/:guildId/protection', async (req: AuthenticatedRequest, res) => {
  const guildId = String(req.params.guildId);
  const patch = req.body as Record<string, unknown>;

  if (req.session!.isDemo || !isDbConnected()) {
    const current = getOrCreateDemoProtection(guildId);
    Object.assign(current, patch);
    res.json({ protection: current });
    return;
  }

  try {
    const updated = await ProtectionSettings.findOneAndUpdate(
      { guildId },
      { $set: patch },
      { upsert: true, new: true }
    ).lean();
    res.json({ protection: updated });
  } catch (err) {
    console.error('[Protection] Patch error:', err);
    res.status(500).json({ error: 'Failed to update protection settings' });
  }
});

export default router;
