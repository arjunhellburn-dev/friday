import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowRight, Crown, Image, Palette, Sparkles } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { GuildSettings } from '../types/friday';
import { HudCard, SaveBar, StatusBadge } from '../components/ui/HudPrimitives';
import { PremiumBadge, PremiumGate } from '../components/ui/PremiumGate';

const COLOR_PRESETS = ['#5865F2', '#00E5FF', '#3B82F6', '#10B981', '#F59E0B', '#EC4899'];

export const CustomBrandingPage: React.FC = () => {
  const { guildId } = useParams();
  const navigate = useNavigate();
  const { notify, guilds } = useAuth();
  const guild = guilds.find((g) => g.id === guildId);

  const [original, setOriginal] = useState<GuildSettings | null>(null);
  const [draft, setDraft] = useState<GuildSettings | null>(null);
  const [premiumTier, setPremiumTier] = useState('free');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!guildId) return;
    api
      .get<{ settings: GuildSettings; premiumTier: string }>(`/api/guilds/${guildId}/overview`)
      .then((res) => {
        setOriginal(res.settings);
        setDraft(structuredClone(res.settings));
        setPremiumTier(res.premiumTier || 'free');
      })
      .catch((err) => notify(err.message, 'error'));
  }, [guildId, notify]);

  const isPremium = premiumTier !== 'free';
  const dirty =
    Boolean(original && draft) &&
    JSON.stringify(original!.branding) !== JSON.stringify(draft!.branding);

  const handleSave = async () => {
    if (!guildId || !draft) return;
    setSaving(true);
    try {
      const res = await api.patch<{ settings: GuildSettings }>(
        `/api/guilds/${guildId}/settings`,
        { branding: draft.branding }
      );
      setOriginal(res.settings);
      setDraft(structuredClone(res.settings));
      notify('Custom branding synchronized');
    } catch (err) {
      notify((err as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  if (!draft) return <div className="h-48 rounded-xl bg-obsidian-900/60 animate-pulse" />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-widest text-arc-cyan">
            <span>Custom Branding Studio</span>
            <PremiumBadge label={isPremium ? premiumTier : 'PRO ADD-ON'} />
          </div>
          <h1 className="text-2xl font-display font-bold text-white mt-0.5">
            Personalize F.R.I.D.A.Y for {guild?.name || 'Your Server'}
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Replace default bot identity across embeds, welcome cards, and panels with your server&apos;s own logo, banner, accent color, and footer.
          </p>
        </div>

        {!isPremium && (
          <button
            onClick={() => navigate(`/guilds/${guildId}/custom-branding/buy`)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 font-semibold text-xs hover:brightness-110 transition shadow-lg shrink-0"
          >
            <Crown className="w-4 h-4" />
            Buy Custom Branding
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {!isPremium && (
        <HudCard className="p-4 border-amber-500/35 bg-amber-500/[0.06] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-300 shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="text-xs">
              <div className="font-semibold text-white">
                Custom Branding is a Premium Add-on
              </div>
              <div className="text-slate-300">
                Preview your custom identity below, then unlock Custom Branding to apply it live in Discord.
              </div>
            </div>
          </div>
          <button
            onClick={() => navigate(`/guilds/${guildId}/custom-branding/buy`)}
            className="px-3.5 py-1.5 rounded-lg bg-amber-400 text-slate-950 font-semibold text-xs hover:bg-amber-300 transition shrink-0"
          >
            View Plans →
          </button>
        </HudCard>
      )}

      <div className="grid lg:grid-cols-2 gap-5">
        {/* Branding Controls */}
        <PremiumGate
          unlocked={isPremium}
          featureName="Custom Branding Controls"
          description="Upgrade this server to customize F.R.I.D.A.Y's logo, banner, accent color, and footer text."
        >
          <HudCard reticle className="p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Palette className="w-4 h-4 text-arc-cyan" />
                <h2 className="font-display font-semibold text-base text-white">
                  Identity &amp; Visual Overrides
                </h2>
              </div>
              <StatusBadge label="SYNCED TO BOT" tone="cyan" />
            </div>

            <div>
              <label className="text-xs font-mono text-slate-400">Custom Footer / Brand Name</label>
              <input
                value={draft.branding.footerText}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    branding: { ...draft.branding, footerText: e.target.value },
                  })
                }
                placeholder="e.g. Hellburn's Club Security"
                className="w-full mt-1 rounded-lg bg-obsidian-950/80 border border-white/10 px-3 py-2 text-xs text-white outline-none focus:border-arc-cyan/50"
              />
            </div>

            <div>
              <label className="text-xs font-mono text-slate-400">Custom Logo / Avatar URL</label>
              <input
                value={draft.branding.logoUrl || ''}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    branding: { ...draft.branding, logoUrl: e.target.value || null },
                  })
                }
                placeholder="https://cdn.discordapp.com/..."
                className="w-full mt-1 rounded-lg bg-obsidian-950/80 border border-white/10 px-3 py-2 text-xs font-mono text-white outline-none focus:border-arc-cyan/50"
              />
            </div>

            <div>
              <label className="text-xs font-mono text-slate-400">Custom Embed Banner URL</label>
              <input
                value={draft.branding.bannerUrl || ''}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    branding: { ...draft.branding, bannerUrl: e.target.value || null },
                  })
                }
                placeholder="https://i.imgur.com/..."
                className="w-full mt-1 rounded-lg bg-obsidian-950/80 border border-white/10 px-3 py-2 text-xs font-mono text-white outline-none focus:border-arc-cyan/50"
              />
            </div>

            <div>
              <label className="text-xs font-mono text-slate-400">Global Accent Color</label>
              <div className="flex flex-wrap items-center gap-2 mt-1.5">
                <input
                  type="color"
                  value={draft.branding.accentColor}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      branding: { ...draft.branding, accentColor: e.target.value },
                    })
                  }
                  className="h-9 w-11 rounded bg-transparent border border-white/10 cursor-pointer"
                />
                <input
                  value={draft.branding.accentColor}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      branding: { ...draft.branding, accentColor: e.target.value },
                    })
                  }
                  className="w-28 rounded-lg bg-obsidian-950/80 border border-white/10 px-3 py-2 text-xs font-mono text-white"
                />
                <div className="flex items-center gap-1.5 ml-auto">
                  {COLOR_PRESETS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() =>
                        setDraft({
                          ...draft,
                          branding: { ...draft.branding, accentColor: c },
                        })
                      }
                      className="w-6 h-6 rounded-full border border-white/20 transition hover:scale-110"
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>
            </div>
          </HudCard>
        </PremiumGate>

        {/* Live Discord Branding Preview */}
        <HudCard className="p-5 space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono uppercase text-arc-cyan">
              Live Discord Message Preview
            </span>
            <StatusBadge label={isPremium ? 'ACTIVE BRANDING' : 'PREVIEW'} tone="blurple" />
          </div>

          <div className="p-4 rounded-xl bg-[#313338] border border-white/10 space-y-3">
            <div className="flex items-center gap-2.5">
              {draft.branding.logoUrl ? (
                <img
                  src={draft.branding.logoUrl}
                  alt="Custom Avatar"
                  className="w-9 h-9 rounded-full object-cover border border-white/20"
                />
              ) : (
                <div className="w-9 h-9 rounded-full bg-arc-cyan/20 border border-arc-cyan/50 flex items-center justify-center text-xs font-bold text-arc-cyan">
                  FR
                </div>
              )}
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="text-sm font-semibold text-white">
                    {guild?.name || 'F.R.I.D.A.Y'}
                  </span>
                  <span className="px-1.5 py-0.2 rounded bg-[#5865F2] text-[10px] font-semibold text-white">
                    APP
                  </span>
                </div>
                <div className="text-[11px] text-slate-400">Today at 5:45 PM</div>
              </div>
            </div>

            <div
              className="rounded-lg bg-[#2B2D31] p-4 border-l-4 space-y-2.5"
              style={{ borderLeftColor: draft.branding.accentColor || '#5865F2' }}
            >
              <div className="font-semibold text-sm text-white">
                🛡️ Moderation &amp; Security Alert
              </div>
              <p className="text-xs text-slate-200 leading-relaxed">
                This is how embeds, moderation logs, welcome cards, and ticket panels appear in{' '}
                <strong>{guild?.name || 'your server'}</strong> using your custom branding.
              </p>

              {draft.branding.bannerUrl ? (
                <img
                  src={draft.branding.bannerUrl}
                  alt="Custom Banner"
                  className="w-full h-32 object-cover rounded-md border border-white/10"
                />
              ) : (
                <div className="w-full h-20 rounded-md border border-dashed border-white/10 flex items-center justify-center gap-2 text-[11px] text-slate-400">
                  <Image className="w-4 h-4" />
                  Optional custom banner image
                </div>
              )}

              <div className="pt-2 text-[10px] text-slate-400 border-t border-white/5 flex items-center justify-between">
                <span>{draft.branding.footerText || 'F.R.I.D.A.Y'}</span>
                <span>Club DevX</span>
              </div>
            </div>
          </div>
        </HudCard>
      </div>

      <SaveBar
        dirty={dirty}
        saving={saving}
        onSave={handleSave}
        onReset={() => original && setDraft(structuredClone(original))}
      />
    </div>
  );
};
