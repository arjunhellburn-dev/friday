import React, { useEffect, useState } from 'react';
import { AlertTriangle, Crown, KeyRound, Plus, Terminal, Trash2 } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { HudCard, HudToggle, StatusBadge } from '../components/ui/HudPrimitives';

interface DevStatusResponse {
  botConfig: {
    maintenance: { enabled: boolean; reason: string; updatedAt: string | null };
  };
  premiumRecords: Array<{
    targetId: string;
    tier: 'basic' | 'pro' | 'lifetime';
    notes: string | null;
  }>;
  errorLogs: Array<{
    _id: string;
    source: string;
    message: string;
    guildId: string | null;
    commandName: string | null;
    createdAt: string;
  }>;
  access?: {
    ownerIds: string[];
    envDeveloperIds: string[];
    dynamicDeveloperIds: string[];
  };
  telemetry: {
    uptimeSec: number;
    memoryMb: number;
    dbConnected: boolean;
    mode: string;
  };
}

export const DeveloperPage: React.FC = () => {
  const { notify } = useAuth();
  const [data, setData] = useState<DevStatusResponse | null>(null);
  const [reason, setReason] = useState('');
  const [guildIdInput, setGuildIdInput] = useState('');
  const [tierInput, setTierInput] = useState<'basic' | 'pro' | 'lifetime'>('pro');
  const [devIdInput, setDevIdInput] = useState('');

  const load = () => {
    api
      .get<DevStatusResponse>('/api/dev/status')
      .then((res) => {
        setData(res);
        setReason(res.botConfig.maintenance.reason);
      })
      .catch((err) => notify(err.message, 'error'));
  };

  useEffect(() => {
    load();
  }, []);

  const toggleMaintenance = async (enabled: boolean) => {
    try {
      const res = await api.patch<{ botConfig: DevStatusResponse['botConfig'] }>(
        '/api/dev/maintenance',
        { enabled, reason }
      );
      setData((prev) => (prev ? { ...prev, botConfig: res.botConfig } : prev));
      notify(`Global maintenance ${enabled ? 'ENABLED' : 'DISABLED'}`, enabled ? 'info' : 'success');
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  };

  const grantPremium = async () => {
    if (!guildIdInput.trim()) return;
    try {
      await api.post('/api/dev/premium', {
        targetId: guildIdInput.trim(),
        tier: tierInput,
      });
      setGuildIdInput('');
      load();
      notify('Premium tier granted');
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  };

  const revokePremium = async (targetId: string) => {
    try {
      await api.delete(`/api/dev/premium/${targetId}`);
      load();
      notify('Premium revoked');
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  };

  const addDeveloper = async () => {
    if (!devIdInput.trim()) return;
    try {
      await api.post('/api/dev/developers', { userId: devIdInput.trim() });
      setDevIdInput('');
      load();
      notify('Developer access granted');
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  };

  const removeDeveloper = async (userId: string) => {
    try {
      await api.delete(`/api/dev/developers/${userId}`);
      load();
      notify('Developer access removed');
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  };

  const clearErrors = async () => {
    try {
      await api.delete('/api/dev/errors');
      load();
      notify('Error logs cleared');
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  };

  if (!data) return <div className="h-48 rounded-xl bg-obsidian-900/60 animate-pulse" />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="text-xs font-mono uppercase tracking-widest text-amber-400">
            Owner Override
          </div>
          <h1 className="text-2xl font-display font-bold text-white mt-0.5">
            F.R.I.D.A.Y Developer Console
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <StatusBadge label={`MEM: ${data.telemetry.memoryMb} MB`} tone="cyan" />
          <StatusBadge label={`MODE: ${data.telemetry.mode}`} tone="amber" />
        </div>
      </div>

      <div className="grid lg:grid-cols-2 gap-5">
        {/* Maintenance */}
        <HudCard reticle className="p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Terminal className="w-4 h-4 text-amber-400" />
              <h2 className="font-display font-semibold text-base text-white">
                Global Maintenance Mode
              </h2>
            </div>
            <HudToggle
              checked={data.botConfig.maintenance.enabled}
              onChange={toggleMaintenance}
            />
          </div>
          <textarea
            rows={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="w-full rounded-lg bg-obsidian-950/80 border border-white/10 p-3 text-xs text-white outline-none focus:border-arc-cyan/50"
          />
          <button
            onClick={() => toggleMaintenance(data.botConfig.maintenance.enabled)}
            className="px-4 py-1.5 rounded-lg bg-amber-500/20 text-amber-300 border border-amber-500/35 text-xs font-semibold hover:bg-amber-500 hover:text-slate-950 transition"
          >
            Update Maintenance Message
          </button>
        </HudCard>

        {/* Premium Grants */}
        <HudCard className="p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Crown className="w-4 h-4 text-arc-cyan" />
            <h2 className="font-display font-semibold text-base text-white">
              Guild Premium Licenses
            </h2>
          </div>

          <div className="flex gap-2">
            <input
              value={guildIdInput}
              onChange={(e) => setGuildIdInput(e.target.value)}
              placeholder="Guild ID..."
              className="flex-1 rounded-lg bg-obsidian-950/80 border border-white/10 px-3 py-1.5 text-xs font-mono text-white"
            />
            <select
              value={tierInput}
              onChange={(e) => setTierInput(e.target.value as 'basic' | 'pro' | 'lifetime')}
              className="rounded-lg bg-obsidian-950/80 border border-white/10 px-2.5 py-1.5 text-xs text-white"
            >
              <option value="basic">Basic</option>
              <option value="pro">Pro</option>
              <option value="lifetime">Lifetime</option>
            </select>
            <button
              onClick={grantPremium}
              className="px-3 py-1.5 rounded-lg bg-arc-cyan text-slate-950 text-xs font-semibold hover:bg-cyan-300 transition"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>

          <div className="space-y-2 max-h-48 overflow-y-auto">
            {data.premiumRecords.map((rec) => (
              <div
                key={rec.targetId}
                className="flex items-center justify-between px-3 py-2 rounded-lg bg-obsidian-950/70 border border-white/10 text-xs"
              >
                <div>
                  <span className="font-mono text-white">{rec.targetId}</span>
                  <span className="ml-2 text-slate-400">{rec.notes}</span>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge label={rec.tier} tone="blurple" />
                  <button
                    onClick={() => revokePremium(rec.targetId)}
                    className="p-1 text-slate-400 hover:text-red-400"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </HudCard>
      </div>

      {/* Owner & Developer Access */}
      <HudCard reticle className="p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-arc-cyan" />
            <div>
              <h2 className="font-display font-semibold text-base text-white">
                Owner &amp; Developer Access Control
              </h2>
              <p className="text-xs text-slate-400">
                Discord Application Owners and authorized Developers can manage global bot settings, premium licenses, and error telemetry.
              </p>
            </div>
          </div>
          <StatusBadge label="AUTO OWNER SYNC" tone="emerald" />
        </div>

        <div className="flex gap-2 max-w-md">
          <input
            value={devIdInput}
            onChange={(e) => setDevIdInput(e.target.value)}
            placeholder="Discord User ID to grant developer access..."
            className="flex-1 rounded-lg bg-obsidian-950/80 border border-white/10 px-3 py-1.5 text-xs font-mono text-white"
          />
          <button
            onClick={addDeveloper}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-arc-cyan text-slate-950 text-xs font-semibold hover:bg-cyan-300 transition"
          >
            <Plus className="w-4 h-4" /> Grant
          </button>
        </div>

        <div className="grid sm:grid-cols-3 gap-3 text-xs">
          <div className="p-3 rounded-lg bg-obsidian-950/70 border border-white/10 space-y-1.5">
            <div className="font-mono text-[10px] uppercase text-emerald-400">
              Discord App Owners
            </div>
            {(data.access?.ownerIds ?? []).length > 0 ? (
              data.access!.ownerIds.map((id) => (
                <div key={id} className="font-mono text-slate-200">
                  {id}
                </div>
              ))
            ) : (
              <div className="text-slate-500">Detected when DISCORD_TOKEN is set</div>
            )}
          </div>

          <div className="p-3 rounded-lg bg-obsidian-950/70 border border-white/10 space-y-1.5">
            <div className="font-mono text-[10px] uppercase text-indigo-400">
              .env DEVELOPER_IDS
            </div>
            {(data.access?.envDeveloperIds ?? []).length > 0 ? (
              data.access!.envDeveloperIds.map((id) => (
                <div key={id} className="font-mono text-slate-200">
                  {id}
                </div>
              ))
            ) : (
              <div className="text-slate-500">None configured in .env</div>
            )}
          </div>

          <div className="p-3 rounded-lg bg-obsidian-950/70 border border-white/10 space-y-1.5">
            <div className="font-mono text-[10px] uppercase text-arc-cyan">
              Dashboard-Added Developers
            </div>
            {(data.access?.dynamicDeveloperIds ?? []).length > 0 ? (
              data.access!.dynamicDeveloperIds.map((id) => (
                <div key={id} className="flex items-center justify-between font-mono text-slate-200">
                  <span>{id}</span>
                  <button
                    onClick={() => removeDeveloper(id)}
                    className="text-slate-400 hover:text-red-400"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            ) : (
              <div className="text-slate-500">No dynamic developers added</div>
            )}
          </div>
        </div>
      </HudCard>

      {/* Error Logs */}
      <HudCard className="p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-red-400" />
            <h2 className="font-display font-semibold text-base text-white">
              Runtime Error Telemetry
            </h2>
          </div>
          {data.errorLogs.length > 0 && (
            <button
              onClick={clearErrors}
              className="px-3 py-1 rounded-lg border border-red-500/30 text-xs text-red-300 hover:bg-red-500/10 transition"
            >
              Clear Logs
            </button>
          )}
        </div>
        <div className="space-y-2">
          {data.errorLogs.map((err) => (
            <div
              key={err._id}
              className="p-3 rounded-lg bg-obsidian-950/70 border border-red-500/20 text-xs space-y-1"
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-red-300">{err.source}</span>
                <span className="font-mono text-[11px] text-slate-500">
                  {new Date(err.createdAt).toLocaleString()}
                </span>
              </div>
              <div className="text-slate-200">{err.message}</div>
            </div>
          ))}
        </div>
      </HudCard>
    </div>
  );
};
