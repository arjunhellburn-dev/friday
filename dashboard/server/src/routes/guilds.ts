import { Router } from 'express';
import { AuthenticatedRequest, requireAuth } from '../middleware/auth';
import { isDbConnected } from '../db/connection';
import { GuildSettings } from '../models/GuildSettings';
import { ProtectionSettings } from '../models/ProtectionSettings';
import { Infraction } from '../models/Infraction';
import { Ticket } from '../models/Ticket';
import { EconomyProfile } from '../models/EconomyProfile';
import { Premium } from '../models/Premium';
import { getGuildPremiumTier, isPremiumTier } from '../services/premiumGate';
import {
  fetchGuildResources,
  fetchUserManageableGuilds,
} from '../services/discordApi';
import {
  demoEconomyLeaderboard,
  demoGuilds,
  demoInfractions,
  demoPremiumRecords,
  demoResourcesByGuild,
  demoTickets,
  getOrCreateDemoGuildSettings,
  getOrCreateDemoProtection,
} from '../services/demoStore';
import { env } from '../config/env';

const router = Router();
router.use(requireAuth);

router.get('/', async (req: AuthenticatedRequest, res) => {
  try {
    if (req.session!.isDemo || !req.session!.accessToken) {
      res.json({
        guilds: demoGuilds,
        inviteClientId: env.discordClientId || '120000000000000000',
      });
      return;
    }

    const guilds = await fetchUserManageableGuilds(req.session!.accessToken);
    let premiumMap = new Map<string, string>();
    if (isDbConnected()) {
      const prems = await Premium.find({
        targetId: { $in: guilds.map((g) => g.id) },
        active: true,
      }).lean();
      premiumMap = new Map(prems.map((p) => [p.targetId, p.tier]));
    }

    res.json({
      guilds: guilds.map((g) => ({
        ...g,
        premiumTier: premiumMap.get(g.id) ?? 'free',
      })),
      inviteClientId: env.discordClientId,
    });
  } catch (err) {
    console.error('[Guilds] List error:', err);
    res.status(500).json({ error: 'Failed to load manageable guilds' });
  }
});

router.get('/:guildId/resources', async (req: AuthenticatedRequest, res) => {
  const guildId = String(req.params.guildId);
  if (req.session!.isDemo || !isDbConnected()) {
    const fallback = demoResourcesByGuild[guildId] ?? { channels: [], roles: [] };
    const guild = demoGuilds.find((g) => g.id === guildId);
    res.json({
      ...fallback,
      memberCount: guild?.memberCount ?? 0,
    });
    return;
  }

  try {
    const resources = await fetchGuildResources(guildId);
    res.json(resources);
  } catch (err) {
    console.error('[Guilds] Resources error:', err);
    res.status(500).json({ error: 'Failed to fetch guild resources' });
  }
});

router.get('/:guildId/overview', async (req: AuthenticatedRequest, res) => {
  const guildId = String(req.params.guildId);

  if (req.session!.isDemo || !isDbConnected()) {
    const settings = getOrCreateDemoGuildSettings(guildId);
    const protection = getOrCreateDemoProtection(guildId);
    const infractions = demoInfractions.filter((i) => i.guildId === guildId);
    const tickets = demoTickets.filter((t) => t.guildId === guildId);
    const econ = demoEconomyLeaderboard.filter((e) => e.guildId === guildId);
    const prem = demoPremiumRecords.find((p) => p.targetId === guildId && p.active);

    const economyCirculation = econ.reduce((sum, u) => sum + u.wallet + u.bank, 0);

    res.json({
      settings,
      protection,
      premiumTier: (prem as { tier?: string } | null)?.tier ?? 'free',
      kpis: {
        totalInfractions: infractions.length,
        activeInfractions: infractions.filter((i) => i.active).length,
        openTickets: tickets.filter((t) => t.status === 'open').length,
        totalVerified: settings.verification.stats.totalVerified,
        economyCirculation,
      },
      recentInfractions: infractions.slice(0, 5),
      activitySeries: [
        { day: 'Mon', actions: 4, messages: 1240, verified: 18 },
        { day: 'Tue', actions: 7, messages: 1490, verified: 24 },
        { day: 'Wed', actions: 3, messages: 1310, verified: 15 },
        { day: 'Thu', actions: 11, messages: 1820, verified: 31 },
        { day: 'Fri', actions: 6, messages: 2150, verified: 42 },
        { day: 'Sat', actions: 9, messages: 2480, verified: 56 },
        { day: 'Sun', actions: 5, messages: 1960, verified: 29 },
      ],
    });
    return;
  }

  try {
    const [settings, protection, infractions, openTickets, econAgg, prem] =
      await Promise.all([
        GuildSettings.findOneAndUpdate(
          { guildId },
          { $setOnInsert: { guildId } },
          { upsert: true, new: true }
        ).lean(),
        ProtectionSettings.findOneAndUpdate(
          { guildId },
          { $setOnInsert: { guildId } },
          { upsert: true, new: true }
        ).lean(),
        Infraction.find({ guildId }).sort({ caseId: -1 }).limit(5).lean(),
        Ticket.countDocuments({ guildId, status: 'open' }),
        EconomyProfile.aggregate([
          { $match: { guildId } },
          { $group: { _id: null, total: { $sum: { $add: ['$wallet', '$bank'] } } } },
        ]),
        Premium.findOne({ targetId: guildId, active: true }).lean(),
      ]);

    const totalInfractions = await Infraction.countDocuments({ guildId });
    const activeInfractions = await Infraction.countDocuments({ guildId, active: true });

    res.json({
      settings,
      protection,
      premiumTier: (prem as { tier?: string } | null)?.tier ?? 'free',
      kpis: {
        totalInfractions,
        activeInfractions,
        openTickets,
        totalVerified: (settings as { verification?: { stats?: { totalVerified?: number } } })
          ?.verification?.stats?.totalVerified ?? 0,
        economyCirculation: econAgg[0]?.total ?? 0,
      },
      recentInfractions: infractions,
      activitySeries: [
        { day: 'Mon', actions: 0, messages: 0, verified: 0 },
        { day: 'Tue', actions: 0, messages: 0, verified: 0 },
        { day: 'Wed', actions: 0, messages: 0, verified: 0 },
        { day: 'Thu', actions: 0, messages: 0, verified: 0 },
        { day: 'Fri', actions: 0, messages: 0, verified: 0 },
        { day: 'Sat', actions: 0, messages: 0, verified: 0 },
        { day: 'Sun', actions: totalInfractions, messages: 0, verified: 0 },
      ],
    });
  } catch (err) {
    console.error('[Guilds] Overview error:', err);
    res.status(500).json({ error: 'Failed to load guild overview' });
  }
});

router.patch('/:guildId/settings', async (req: AuthenticatedRequest, res) => {
  const guildId = String(req.params.guildId);
  const patch = req.body as Record<string, unknown>;

  const tier = await getGuildPremiumTier(guildId, req.session!.isDemo);
  if (!isPremiumTier(tier)) {
    if (typeof patch.prefix === 'string' && patch.prefix !== '!') {
      res.status(403).json({
        error: 'Custom Prefix is a Premium feature. Upgrade to Basic/Pro to unlock.',
        code: 'PREMIUM_REQUIRED',
        feature: 'customPrefix',
      });
      return;
    }

    const ver = patch.verification as { type?: string } | undefined;
    if (
      ver?.type &&
      ['adaptive', 'webcheck', 'passcode', 'allowlist'].includes(ver.type)
    ) {
      res.status(403).json({
        error: `Verification mode "${ver.type}" requires Premium. Free servers include Button & Captcha.`,
        code: 'PREMIUM_REQUIRED',
        feature: 'advancedVerification',
      });
      return;
    }

    const tkt = patch.tickets as { categories?: unknown[]; dmTranscript?: boolean } | undefined;
    if (tkt?.categories && tkt.categories.length > 2) {
      res.status(403).json({
        error: 'More than 2 ticket categories requires Premium (Advanced Tickets).',
        code: 'PREMIUM_REQUIRED',
        feature: 'advancedTickets',
      });
      return;
    }
  }

  if (req.session!.isDemo || !isDbConnected()) {
    const current = getOrCreateDemoGuildSettings(guildId);
    const updated = deepMerge(current, patch);
    res.json({ settings: updated });
    return;
  }

  try {
    const updated = await GuildSettings.findOneAndUpdate(
      { guildId },
      { $set: patch },
      { upsert: true, new: true }
    ).lean();
    res.json({ settings: updated });
  } catch (err) {
    console.error('[Guilds] Patch settings error:', err);
    res.status(500).json({ error: 'Failed to update guild settings' });
  }
});

function deepMerge<T extends Record<string, unknown>>(target: T, source: Record<string, unknown>): T {
  for (const key of Object.keys(source)) {
    const val = source[key];
    if (
      val &&
      typeof val === 'object' &&
      !Array.isArray(val) &&
      target[key] &&
      typeof target[key] === 'object' &&
      !Array.isArray(target[key])
    ) {
      deepMerge(target[key] as Record<string, unknown>, val as Record<string, unknown>);
    } else {
      (target as Record<string, unknown>)[key] = val;
    }
  }
  return target;
}

router.post('/:guildId/premium/activate-demo', async (req: AuthenticatedRequest, res) => {
  const guildId = String(req.params.guildId);
  const { tier } = req.body as { tier?: 'basic' | 'pro' | 'lifetime' };
  const chosenTier = tier || 'pro';

  if (!req.session!.isDemo && !req.session!.isDeveloper) {
    res.status(403).json({
      error: 'Direct activation is only available in Demo Mode or for Bot Developers.',
    });
    return;
  }

  if (req.session!.isDemo || !isDbConnected()) {
    const existing = demoPremiumRecords.find((p) => p.targetId === guildId);
    if (existing) {
      existing.tier = chosenTier;
      existing.active = true;
    } else {
      demoPremiumRecords.push({
        targetId: guildId,
        targetType: 'guild',
        tier: chosenTier,
        grantedBy: req.session!.userId,
        expiresAt: null,
        active: true,
        notes: 'Activated via Custom Branding Store',
      });
    }
    const g = demoGuilds.find((item) => item.id === guildId);
    if (g) g.premiumTier = chosenTier;
    res.json({ ok: true, tier: chosenTier });
    return;
  }

  try {
    await Premium.findOneAndUpdate(
      { targetId: guildId },
      {
        $set: {
          targetId: guildId,
          targetType: 'guild',
          tier: chosenTier,
          grantedBy: req.session!.userId,
          active: true,
          notes: 'Activated via Dashboard Store',
        },
      },
      { upsert: true, new: true }
    );
    res.json({ ok: true, tier: chosenTier });
  } catch (err) {
    console.error('[Guilds] Activate premium error:', err);
    res.status(500).json({ error: 'Failed to activate premium' });
  }
});

export default router;
