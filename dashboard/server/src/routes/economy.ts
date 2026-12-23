import { Router } from 'express';
import { AuthenticatedRequest, requireAuth } from '../middleware/auth';
import { isDbConnected } from '../db/connection';
import { EconomyProfile } from '../models/EconomyProfile';
import { demoEconomyLeaderboard } from '../services/demoStore';

const router = Router();
router.use(requireAuth);

router.get('/:guildId/economy/leaderboard', async (req: AuthenticatedRequest, res) => {
  const guildId = String(req.params.guildId);

  if (req.session!.isDemo || !isDbConnected()) {
    const profiles = demoEconomyLeaderboard.filter((p) => p.guildId === guildId);
    res.json({ profiles });
    return;
  }

  try {
    const profiles = await EconomyProfile.aggregate([
      { $match: { guildId } },
      { $addFields: { total: { $add: ['$wallet', '$bank'] } } },
      { $sort: { total: -1 } },
      { $limit: 25 },
    ]);
    res.json({ profiles });
  } catch (err) {
    console.error('[Economy] Leaderboard error:', err);
    res.status(500).json({ error: 'Failed to load economy leaderboard' });
  }
});

export default router;
