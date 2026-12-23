import { Router } from 'express';
import { AuthenticatedRequest, requireAuth } from '../middleware/auth';
import { isDbConnected } from '../db/connection';
import { Infraction } from '../models/Infraction';
import { demoInfractions } from '../services/demoStore';

const router = Router();
router.use(requireAuth);

router.get('/:guildId/infractions', async (req: AuthenticatedRequest, res) => {
  const guildId = String(req.params.guildId);
  const type = req.query.type ? String(req.query.type).toUpperCase() : '';
  const search = req.query.search ? String(req.query.search).toLowerCase() : '';

  if (req.session!.isDemo || !isDbConnected()) {
    let items = demoInfractions.filter((i) => i.guildId === guildId);
    if (type && type !== 'ALL') {
      items = items.filter((i) => i.type === type);
    }
    if (search) {
      items = items.filter(
        (i) =>
          String(i.caseId).includes(search) ||
          i.targetTag.toLowerCase().includes(search) ||
          i.moderatorTag.toLowerCase().includes(search) ||
          i.reason.toLowerCase().includes(search)
      );
    }
    res.json({ infractions: items });
    return;
  }

  try {
    const filter: Record<string, unknown> = { guildId };
    if (type && type !== 'ALL') filter.type = type;
    if (search) {
      const asNum = Number(search);
      filter.$or = [
        ...(Number.isFinite(asNum) ? [{ caseId: asNum }] : []),
        { targetTag: { $regex: search, $options: 'i' } },
        { moderatorTag: { $regex: search, $options: 'i' } },
        { reason: { $regex: search, $options: 'i' } },
      ];
    }
    const infractions = await Infraction.find(filter)
      .sort({ caseId: -1 })
      .limit(100)
      .lean();
    res.json({ infractions });
  } catch (err) {
    console.error('[Moderation] Fetch infractions error:', err);
    res.status(500).json({ error: 'Failed to load infractions' });
  }
});

router.patch('/:guildId/infractions/:caseId', async (req: AuthenticatedRequest, res) => {
  const guildId = String(req.params.guildId);
  const caseId = Number(req.params.caseId);
  const { reason, active } = req.body as { reason?: string; active?: boolean };

  if (req.session!.isDemo || !isDbConnected()) {
    const item = demoInfractions.find(
      (i) => i.guildId === guildId && i.caseId === caseId
    );
    if (!item) {
      res.status(404).json({ error: 'Case not found' });
      return;
    }
    if (typeof reason === 'string') item.reason = reason;
    if (typeof active === 'boolean') item.active = active;
    res.json({ infraction: item });
    return;
  }

  try {
    const update: Record<string, unknown> = {};
    if (typeof reason === 'string') update.reason = reason;
    if (typeof active === 'boolean') update.active = active;

    const updated = await Infraction.findOneAndUpdate(
      { guildId, caseId },
      { $set: update },
      { new: true }
    ).lean();
    if (!updated) {
      res.status(404).json({ error: 'Case not found' });
      return;
    }
    res.json({ infraction: updated });
  } catch (err) {
    console.error('[Moderation] Update infraction error:', err);
    res.status(500).json({ error: 'Failed to update case' });
  }
});

export default router;
