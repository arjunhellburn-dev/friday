import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Check,
  Coins,
  Crown,
  Gavel,
  Lock,
  ShieldCheck,
  Ticket,
  UserCheck,
} from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { GuildSettings, Infraction, ProtectionSettings } from '../types/friday';
import { HudCard, HudToggle, KpiTile, StatusBadge } from '../components/ui/HudPrimitives';
import { PremiumBadge } from '../components/ui/PremiumGate';

interface OverviewResponse {
  settings: GuildSettings;
  protection: ProtectionSettings;
  premiumTier: string;
  kpis: {
    totalInfractions: number;
    activeInfractions: number;
    openTickets: number;
    totalVerified: number;
    economyCirculation: number;
  };
  recentInfractions: Infraction[];
  activitySeries: Array<{ day: string; actions: number; messages: number; verified: number }>;
}

export const OverviewPage: React.FC = () => {
  const { guildId } = useParams();
  const navigate = useNavigate();
  const { notify } = useAuth();
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!guildId) return;
    setLoading(true);
    api
      .get<OverviewResponse>(`/api/guilds/${guildId}/overview`)
      .then(setData)
      .catch((err) => notify(err.message, 'error'))
      .finally(() => setLoading(false));
  }, [guildId, notify]);

  const toggleGuildModule = async (
    key: 'welcome' | 'tickets' | 'verification' | 'autoRole' | 'starboard' | 'auditLogs',
    enabled: boolean
  ) => {
    if (!guildId || !data) return;
    try {
      const updated = await api.patch<{ settings: GuildSettings }>(
        `/api/guilds/${guildId}/settings`,
        { [key]: { ...data.settings[key], enabled } }
      );
      setData({ ...data, settings: updated.settings });
      notify(`${key} ${enabled ? 'enabled' : 'disabled'}`);
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  };

  const toggleProtectionModule = async (
    key: 'antiNuke' | 'antiSpam',
    enabled: boolean
  ) => {
    if (!guildId || !data) return;
    try {
      const updated = await api.patch<{ protection: ProtectionSettings }>(
        `/api/guilds/${guildId}/protection`,
        { [key]: { ...data.protection[key], enabled } }
      );
      setData({ ...data, protection: updated.protection });
      notify(`${key} ${enabled ? 'armed' : 'disarmed'}`);
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  };

  if (loading || !data) {
    return (
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 animate-pulse">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-28 rounded-xl bg-obsidian-900/70 border border-white/5" />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="text-xs font-mono uppercase tracking-widest text-arc-cyan">
            Command Center
          </div>
          <h1 className="text-2xl font-display font-bold text-white mt-0.5">
            Guild Telemetry &amp; Quick Matrix
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <StatusBadge label={`PREFIX: ${data.settings.prefix}`} tone="cyan" />
          <StatusBadge label={`TIER: ${data.premiumTier}`} tone="blurple" />
        </div>
      </div>

      {/* KPI Grid */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiTile
          title="Moderation Cases"
          value={data.kpis.totalInfractions}
          sublabel={`${data.kpis.activeInfractions} currently active`}
          icon={<Gavel className="w-5 h-5" />}
          accent="amber"
        />
        <KpiTile
          title="Open Tickets"
          value={data.kpis.openTickets}
          sublabel={`${data.settings.tickets.ticketCount} total handled`}
          icon={<Ticket className="w-5 h-5" />}
          accent="blurple"
        />
        <KpiTile
          title="Verified Members"
          value={data.kpis.totalVerified.toLocaleString()}
          sublabel={`Mode: ${data.settings.verification.type.toUpperCase()}`}
          icon={<UserCheck className="w-5 h-5" />}
          accent="emerald"
        />
        <KpiTile
          title="Economy Circulation"
          value={data.kpis.economyCirculation.toLocaleString()}
          sublabel="Total wallet + bank coins"
          icon={<Coins className="w-5 h-5" />}
          accent="cyan"
        />
      </div>

      {/* Chart + Quick System Toggles */}
      <div className="grid lg:grid-cols-3 gap-5">
        <HudCard className="lg:col-span-2 p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-display font-semibold text-base text-white">
                7-Day Server Activity &amp; Verifications
              </h2>
              <p className="text-xs text-slate-400">
                Message throughput vs automated verification events
              </p>
            </div>
            <StatusBadge label="TELEMETRY" tone="cyan" />
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.activitySeries}>
                <defs>
                  <linearGradient id="cyanFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#00FF66" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#00FF66" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="blurpleFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#FF7A18" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#FF7A18" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                <XAxis dataKey="day" stroke="#64748b" fontSize={12} />
                <YAxis stroke="#64748b" fontSize={12} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#090B10',
                    borderColor: 'rgba(255,122,24,0.4)',
                    borderRadius: '10px',
                    fontSize: '12px',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="messages"
                  stroke="#FF7A18"
                  strokeWidth={2}
                  fill="url(#blurpleFill)"
                />
                <Area
                  type="monotone"
                  dataKey="verified"
                  stroke="#00FF66"
                  strokeWidth={2}
                  fill="url(#cyanFill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </HudCard>

        <HudCard reticle className="p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display font-semibold text-base text-white">
              Quick System Matrix
            </h2>
            <ShieldCheck className="w-4 h-4 text-arc-cyan" />
          </div>
          <div className="space-y-3.5 pt-1">
            <HudToggle
              label="Anti-Nuke Shield"
              description="Protect channels, roles & bans"
              checked={data.protection.antiNuke.enabled}
              onChange={(v) => toggleProtectionModule('antiNuke', v)}
            />
            <HudToggle
              label="Anti-Spam Engine"
              description="Rate limits & invite filter"
              checked={data.protection.antiSpam.enabled}
              onChange={(v) => toggleProtectionModule('antiSpam', v)}
            />
            <HudToggle
              label="Verification Gate"
              description={`Mode: ${data.settings.verification.type}`}
              checked={data.settings.verification.enabled}
              onChange={(v) => toggleGuildModule('verification', v)}
            />
            <HudToggle
              label="Welcome System"
              description="Greet new members"
              checked={data.settings.welcome.enabled}
              onChange={(v) => toggleGuildModule('welcome', v)}
            />
            <HudToggle
              label="Ticket Desk"
              description="Support panels & transcripts"
              checked={data.settings.tickets.enabled}
              onChange={(v) => toggleGuildModule('tickets', v)}
            />
            <HudToggle
              label="Audit Logs"
              description="Track message edits & deletes"
              checked={data.settings.auditLogs.enabled}
              onChange={(v) => toggleGuildModule('auditLogs', v)}
            />
          </div>
        </HudCard>
      </div>

      {/* Free vs Premium Feature Matrix */}
      <HudCard className="p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
          <div className="flex items-center gap-2">
            <Crown className="w-4 h-4 text-amber-400" />
            <h2 className="font-display font-semibold text-base text-white">
              Plan &amp; Feature Access ({data.premiumTier.toUpperCase()})
            </h2>
          </div>
          {data.premiumTier === 'free' ? (
            <StatusBadge label="FREE TIER — UPGRADE FOR FULL ACCESS" tone="amber" />
          ) : (
            <StatusBadge label="ALL PREMIUM PERKS UNLOCKED" tone="emerald" />
          )}
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          {[
            { name: 'Moderation & Cases', premium: false },
            { name: 'Anti-Nuke & Anti-Spam', premium: false },
            { name: 'Join-to-Create VC (16-btn)', premium: false },
            { name: 'Basic Tickets & Button Verify', premium: false },
            { name: 'Custom Branding & V2 Embeds', premium: true },
            { name: 'Advanced Tickets (>2 cats + DM)', premium: true },
            { name: 'Adaptive / WebCheck Verify', premium: true },
            { name: 'Custom Prefix & Backups', premium: true },
          ].map((feat) => {
            const unlocked = !feat.premium || data.premiumTier !== 'free';
            return (
              <div
                key={feat.name}
                className={`flex items-center justify-between px-3 py-2.5 rounded-lg border ${
                  unlocked
                    ? 'bg-obsidian-950/70 border-white/10 text-slate-200'
                    : 'bg-obsidian-950/40 border-amber-500/20 text-slate-400'
                }`}
              >
                <span className="truncate pr-2">{feat.name}</span>
                {unlocked ? (
                  <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                ) : (
                  <span className="inline-flex items-center gap-1 text-amber-300 shrink-0">
                    <Lock className="w-3 h-3" />
                    <PremiumBadge label="PRO" />
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </HudCard>

      {/* Recent Infractions Feed */}
      <HudCard className="p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-display font-semibold text-base text-white">
            Recent Moderation Cases
          </h2>
          <button
            onClick={() => navigate(`/guilds/${guildId}/moderation`)}
            className="text-xs font-mono text-arc-cyan hover:underline"
          >
            VIEW ALL CASES →
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-white/10 text-slate-400 font-mono uppercase">
                <th className="py-2.5 pr-4">Case</th>
                <th className="py-2.5 pr-4">Type</th>
                <th className="py-2.5 pr-4">Target</th>
                <th className="py-2.5 pr-4">Moderator</th>
                <th className="py-2.5">Reason</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {data.recentInfractions.map((inf) => (
                <tr key={inf.caseId} className="hover:bg-white/[0.02]">
                  <td className="py-2.5 pr-4 font-mono text-arc-cyan">#{inf.caseId}</td>
                  <td className="py-2.5 pr-4">
                    <StatusBadge
                      label={inf.type}
                      tone={
                        inf.type === 'BAN' || inf.type === 'TEMPBAN'
                          ? 'crimson'
                          : inf.type === 'MUTE'
                          ? 'amber'
                          : 'blurple'
                      }
                    />
                  </td>
                  <td className="py-2.5 pr-4 text-slate-200 font-medium">{inf.targetTag}</td>
                  <td className="py-2.5 pr-4 text-slate-400">{inf.moderatorTag}</td>
                  <td className="py-2.5 text-slate-300 max-w-md truncate">{inf.reason}</td>
                </tr>
              ))}
              {data.recentInfractions.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-slate-400">
                    No moderation cases recorded yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </HudCard>
    </div>
  );
};
