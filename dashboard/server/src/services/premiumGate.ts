import { isDbConnected } from '../db/connection';
import { Premium } from '../models/Premium';
import { demoPremiumRecords } from './demoStore';

export type PremiumTier = 'free' | 'basic' | 'pro' | 'lifetime';

export const PREMIUM_FEATURES = {
  customBranding: true,
  advancedTickets: true,
  unlimitedRolePanels: true,
  customPrefix: true,
  unlimitedEmbedTemplates: true,
  dailyMultiplier: true,
  advancedVerification: true,
  advancedStaff: true,
  serverBackups: true,
  autoPurge: true,
  stickyMessages: true,
  advancedJTC: false,
} as const;

export async function getGuildPremiumTier(
  guildId: string,
  isDemo: boolean
): Promise<PremiumTier> {
  if (isDemo || !isDbConnected()) {
    const rec = demoPremiumRecords.find(
      (p) => p.targetId === guildId && p.active
    );
    return (rec?.tier as PremiumTier) ?? 'free';
  }

  const rec = (await Premium.findOne({
    targetId: guildId,
    active: true,
  }).lean()) as { tier?: string; expiresAt?: Date | null } | null;

  if (!rec) return 'free';
  if (rec.expiresAt && new Date(rec.expiresAt).getTime() < Date.now()) {
    return 'free';
  }
  return (rec.tier as PremiumTier) ?? 'pro';
}

export function isPremiumTier(tier: PremiumTier): boolean {
  return tier !== 'free';
}
