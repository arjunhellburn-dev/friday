import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Lock, Play, ShieldCheck, Sparkles, Zap } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api } from '../lib/api';
import { HudCard, StatusBadge } from '../components/ui/HudPrimitives';
import { MatrixBackdrop } from '../components/ui/MatrixBackdrop';

export const LoginPage: React.FC = () => {
  const { user, loginDemo } = useAuth();
  const navigate = useNavigate();
  const [status, setStatus] = useState<{
    oauthConfigured: boolean;
    demoAvailable: boolean;
    dbConnected: boolean;
  } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (user) navigate('/guilds', { replace: true });
  }, [user, navigate]);

  useEffect(() => {
    api
      .get<{ oauthConfigured: boolean; demoAvailable: boolean; dbConnected: boolean }>(
        '/api/auth/status'
      )
      .then(setStatus)
      .catch(() => setStatus({ oauthConfigured: false, demoAvailable: true, dbConnected: false }));
  }, []);

  const handleDemo = async () => {
    setBusy(true);
    try {
      await loginDemo();
      navigate('/guilds');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-6 relative overflow-hidden">
      <MatrixBackdrop opacity={0.18} />
      {/* Ambient Ember & Matrix Glow */}
      <div className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[560px] h-[560px] rounded-full bg-arc-cyan/15 blur-[140px]" />

      <div className="w-full max-w-4xl grid md:grid-cols-2 gap-6 items-center relative z-10">
        {/* Left Hero */}
        <div className="space-y-6">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-arc-cyan/10 border border-arc-cyan/30 text-arc-cyan text-xs font-mono">
            <span className="h-2 w-2 rounded-full bg-arc-cyan animate-pulse" />
            F.R.I.D.A.Y TELEMETRY INTERFACE v1.0
          </div>

          <h1 className="text-4xl sm:text-5xl font-display font-bold tracking-tight text-white leading-tight">
            Command your Discord servers with{' '}
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-arc-cyan via-amber-400 to-arc-emerald">
              precision.
            </span>
          </h1>

          <p className="text-sm text-slate-300 leading-relaxed">
            Real-time control over F.R.I.D.A.Y&apos;s 78 commands, Anti-Nuke &amp; Anti-Spam
            matrices, Moderation cases, Tickets, Verification suites, and Economy telemetry.
          </p>

          <div className="grid grid-cols-3 gap-3 pt-2">
            <div className="p-3 rounded-lg bg-obsidian-900/70 border border-white/10">
              <ShieldCheck className="w-4 h-4 text-arc-cyan mb-1.5" />
              <div className="text-xs font-semibold text-white">Anti-Nuke</div>
              <div className="text-[11px] text-slate-400">3-layer defense</div>
            </div>
            <div className="p-3 rounded-lg bg-obsidian-900/70 border border-white/10">
              <Zap className="w-4 h-4 text-indigo-400 mb-1.5" />
              <div className="text-xs font-semibold text-white">Live Sync</div>
              <div className="text-[11px] text-slate-400">MongoDB parity</div>
            </div>
            <div className="p-3 rounded-lg bg-obsidian-900/70 border border-white/10">
              <Sparkles className="w-4 h-4 text-emerald-400 mb-1.5" />
              <div className="text-xs font-semibold text-white">V2 Embeds</div>
              <div className="text-[11px] text-slate-400">Live preview</div>
            </div>
          </div>
        </div>

        {/* Right Auth Card */}
        <HudCard reticle cyan className="p-7 space-y-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-xl overflow-hidden border border-arc-cyan/50 shadow-hud-cyan shrink-0">
                <img
                  src="/friday-logo.jpg"
                  alt="F.R.I.D.A.Y"
                  className="w-full h-full object-cover"
                />
              </div>
              <div>
                <div className="font-display font-bold text-lg text-white">
                  System Authorization
                </div>
                <div className="text-xs font-mono text-slate-400">
                  SELECT ACCESS PROTOCOL
                </div>
              </div>
            </div>
            <StatusBadge label="ONLINE" tone="emerald" />
          </div>

          <div className="space-y-3">
            {status?.oauthConfigured ? (
              <a
                href="/api/auth/login"
                className="w-full flex items-center justify-center gap-2.5 px-5 py-3 rounded-xl bg-arc-blurple hover:bg-indigo-500 text-white font-semibold text-sm transition shadow-hud-blurple"
              >
                <Lock className="w-4 h-4" />
                Authorize via Discord OAuth2
              </a>
            ) : (
              <div className="p-3.5 rounded-xl bg-obsidian-950/70 border border-white/10 text-xs text-slate-400">
                <div className="font-medium text-slate-200 mb-1">
                  Discord OAuth2 not configured
                </div>
                Add <code className="text-arc-cyan">DISCORD_CLIENT_ID</code> &amp;{' '}
                <code className="text-arc-cyan">DISCORD_CLIENT_SECRET</code> in{' '}
                <code className="text-slate-300">.env</code> to enable live Discord login.
              </div>
            )}

            {(status?.demoAvailable ?? true) && (
              <button
                onClick={handleDemo}
                disabled={busy}
                className="w-full flex items-center justify-center gap-2.5 px-5 py-3 rounded-xl bg-arc-cyan text-slate-950 hover:bg-cyan-300 font-semibold text-sm transition shadow-hud-cyan disabled:opacity-60"
              >
                <Play className="w-4 h-4 fill-current" />
                {busy ? 'Initializing HUD...' : 'Launch Demo Preview Mode'}
              </button>
            )}
          </div>

          <div className="pt-3 border-t border-white/10 flex items-center justify-between text-[11px] font-mono text-slate-400">
            <span>DB: {status?.dbConnected ? 'CONNECTED' : 'DEMO_STORE'}</span>
            <span>PROTO: REST v10</span>
          </div>
        </HudCard>
      </div>
    </div>
  );
};
