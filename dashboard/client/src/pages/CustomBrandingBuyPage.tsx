import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Check, Crown, ShieldCheck, Sparkles, Zap } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { HudCard, StatusBadge } from '../components/ui/HudPrimitives';

export const CustomBrandingBuyPage: React.FC = () => {
  const { guildId } = useParams();
  const navigate = useNavigate();
  const { guilds, refreshGuilds, notify, user } = useAuth();
  const guild = guilds.find((g) => g.id === guildId);

  const [billing, setBilling] = useState<'monthly' | 'yearly'>('yearly');
  const [selectedTier, setSelectedTier] = useState<'pro' | 'lifetime'>('pro');
  const [currentTier, setCurrentTier] = useState<string>('free');
  const [activating, setActivating] = useState(false);

  useEffect(() => {
    if (!guildId) return;
    api
      .get<{ premiumTier: string }>(`/api/guilds/${guildId}/overview`)
      .then((res) => setCurrentTier(res.premiumTier || 'free'))
      .catch(() => {});
  }, [guildId]);

  const handleActivate = async () => {
    if (!guildId) return;
    setActivating(true);
    try {
      await api.post(`/api/guilds/${guildId}/premium/activate-demo`, {
        tier: selectedTier,
      });
      await refreshGuilds();
      setCurrentTier(selectedTier);
      notify(`${selectedTier.toUpperCase()} unlocked for ${guild?.name || 'server'}!`);
      navigate(`/guilds/${guildId}/custom-branding`);
    } catch (err) {
      notify((err as Error).message, 'error');
    } finally {
      setActivating(false);
    }
  };

  const proPrice = billing === 'yearly' ? '$3.99' : '$4.99';

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <button
            onClick={() => navigate(`/guilds/${guildId}/custom-branding`)}
            className="inline-flex items-center gap-1.5 text-xs font-mono text-slate-400 hover:text-arc-cyan mb-2 transition"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Custom Branding
          </button>
          <h1 className="text-2xl sm:text-3xl font-display font-bold text-white">
            Custom Branding &amp; Premium Store
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Purchasing for <span className="text-white font-semibold">{guild?.name || guildId}</span>{' '}
            • Current plan: <span className="text-arc-cyan font-mono uppercase">{currentTier}</span>
          </p>
        </div>

        {/* Billing Toggle */}
        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-obsidian-900 border border-white/10 self-start">
          <button
            onClick={() => setBilling('monthly')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition ${
              billing === 'monthly'
                ? 'bg-arc-blurple text-white'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            Monthly
          </button>
          <button
            onClick={() => setBilling('yearly')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium transition ${
              billing === 'yearly'
                ? 'bg-arc-cyan text-slate-950 font-semibold'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            Yearly
            <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-mono">
              -20%
            </span>
          </button>
        </div>
      </div>

      {/* Pricing Cards */}
      <div className="grid lg:grid-cols-3 gap-5">
        {/* Free Tier */}
        <HudCard className="p-6 flex flex-col justify-between space-y-5">
          <div className="space-y-3">
            <StatusBadge label="STARTER" tone="slate" />
            <h2 className="font-display font-bold text-xl text-white">Free Forever</h2>
            <div className="text-3xl font-display font-bold text-white">
              $0 <span className="text-xs font-normal text-slate-400">/ month</span>
            </div>
            <p className="text-xs text-slate-400">
              All core moderation, anti-nuke, anti-spam, and community tools included free.
            </p>
            <ul className="space-y-2 pt-2 text-xs text-slate-300">
              {[
                'Full Moderation & Case System',
                'Anti-Nuke & Anti-Spam Engine',
                '16-Button Join-to-Create VC',
                'Basic Tickets (up to 2 categories)',
                'Button & Image Captcha Verification',
              ].map((item) => (
                <li key={item} className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="pt-3 border-t border-white/10 text-xs font-mono text-slate-400 text-center">
            {currentTier === 'free' ? 'ACTIVE PLAN' : 'INCLUDED'}
          </div>
        </HudCard>

        {/* Pro / Custom Branding */}
        <HudCard
          cyan={selectedTier === 'pro'}
          reticle={selectedTier === 'pro'}
          className={`p-6 flex flex-col justify-between space-y-5 cursor-pointer transition ${
            selectedTier === 'pro' ? 'ring-1 ring-arc-cyan' : 'hover:border-white/25'
          }`}
        >
          <div onClick={() => setSelectedTier('pro')} className="space-y-3">
            <div className="flex items-center justify-between">
              <StatusBadge label="MOST POPULAR" tone="cyan" />
              <Sparkles className="w-4 h-4 text-arc-cyan" />
            </div>
            <h2 className="font-display font-bold text-xl text-white">
              Custom Branding + Pro
            </h2>
            <div className="text-3xl font-display font-bold text-white">
              {proPrice} <span className="text-xs font-normal text-slate-400">/ month</span>
            </div>
            <p className="text-xs text-slate-300">
              Your server&apos;s own logo, banner, colors, Components V2 welcome, and unlimited tickets.
            </p>
            <ul className="space-y-2 pt-2 text-xs text-slate-200">
              {[
                'Custom Bot Logo, Banner & Footer',
                'Components V2 Welcome Containers',
                'Unlimited Ticket Categories + DM HTML Transcripts',
                'Adaptive, WebCheck & Passcode Verification',
                'Custom Command Prefix & Daily Multiplier',
              ].map((item) => (
                <li key={item} className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-arc-cyan shrink-0" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
          <button
            onClick={() => setSelectedTier('pro')}
            className={`w-full py-2.5 rounded-xl text-xs font-semibold transition ${
              selectedTier === 'pro'
                ? 'bg-arc-cyan text-slate-950 shadow-hud-cyan'
                : 'bg-white/5 text-slate-200 hover:bg-white/10'
            }`}
          >
            {selectedTier === 'pro' ? 'Selected: Pro Plan' : 'Select Pro Plan'}
          </button>
        </HudCard>

        {/* Lifetime */}
        <HudCard
          reticle={selectedTier === 'lifetime'}
          className={`p-6 flex flex-col justify-between space-y-5 cursor-pointer transition ${
            selectedTier === 'lifetime' ? 'ring-1 ring-amber-400' : 'hover:border-white/25'
          }`}
        >
          <div onClick={() => setSelectedTier('lifetime')} className="space-y-3">
            <div className="flex items-center justify-between">
              <StatusBadge label="LIFETIME" tone="amber" />
              <Crown className="w-4 h-4 text-amber-400" />
            </div>
            <h2 className="font-display font-bold text-xl text-white">
              Club DevX Lifetime
            </h2>
            <div className="text-3xl font-display font-bold text-white">
              $39.99 <span className="text-xs font-normal text-slate-400">one-time</span>
            </div>
            <p className="text-xs text-slate-300">
              Permanent Custom Branding &amp; every Pro feature for this server with zero recurring fees.
            </p>
            <ul className="space-y-2 pt-2 text-xs text-slate-200">
              {[
                'Everything in Custom Branding + Pro',
                'Never expires — single one-time unlock',
                'Server Backups & Auto-Purge priority',
                'Early access to new F.R.I.D.A.Y modules',
              ].map((item) => (
                <li key={item} className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
          <button
            onClick={() => setSelectedTier('lifetime')}
            className={`w-full py-2.5 rounded-xl text-xs font-semibold transition ${
              selectedTier === 'lifetime'
                ? 'bg-amber-400 text-slate-950'
                : 'bg-white/5 text-slate-200 hover:bg-white/10'
            }`}
          >
            {selectedTier === 'lifetime' ? 'Selected: Lifetime' : 'Select Lifetime'}
          </button>
        </HudCard>
      </div>

      {/* Checkout Summary Bar */}
      <HudCard cyan className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-arc-cyan/15 border border-arc-cyan/40 flex items-center justify-center text-arc-cyan shrink-0">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div>
            <div className="text-sm font-display font-bold text-white">
              Order Summary: {selectedTier === 'lifetime' ? 'Club DevX Lifetime' : `Custom Branding + Pro (${billing})`}
            </div>
            <div className="text-xs text-slate-400">
              Target Server: <span className="font-mono text-slate-200">{guild?.name} ({guildId})</span>
            </div>
          </div>
        </div>

        <button
          disabled={activating}
          onClick={handleActivate}
          className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-arc-cyan to-arc-blurple text-white font-semibold text-xs hover:brightness-110 transition shadow-hud-cyan disabled:opacity-50"
        >
          <Zap className="w-4 h-4" />
          {activating
            ? 'Activating...'
            : user?.isDemo || user?.isDeveloper
            ? `Activate ${selectedTier.toUpperCase()} Now`
            : `Proceed to Checkout (${selectedTier === 'lifetime' ? '$39.99' : proPrice})`}
        </button>
      </HudCard>
    </div>
  );
};
