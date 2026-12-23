import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Coins, Crown, Tags } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { EconomyUser, GuildSettings } from '../types/friday';
import { HudCard, HudToggle, SaveBar, StatusBadge } from '../components/ui/HudPrimitives';

export const RolesEconomyPage: React.FC = () => {
  const { guildId } = useParams();
  const { notify, resourcesByGuild } = useAuth();
  const roles = resourcesByGuild[guildId || '']?.roles ?? [];

  const [original, setOriginal] = useState<GuildSettings | null>(null);
  const [draft, setDraft] = useState<GuildSettings | null>(null);
  const [leaderboard, setLeaderboard] = useState<EconomyUser[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!guildId) return;
    api
      .get<{ settings: GuildSettings }>(`/api/guilds/${guildId}/overview`)
      .then((res) => {
        setOriginal(res.settings);
        setDraft(structuredClone(res.settings));
      })
      .catch((err) => notify(err.message, 'error'));

    api
      .get<{ profiles: EconomyUser[] }>(`/api/guilds/${guildId}/economy/leaderboard`)
      .then((res) => setLeaderboard(res.profiles))
      .catch(() => {});
  }, [guildId, notify]);

  const dirty =
    Boolean(original && draft) &&
    JSON.stringify(original!.roleGiving) !== JSON.stringify(draft!.roleGiving);

  const saveRoleConfig = async () => {
    if (!guildId || !draft) return;
    setSaving(true);
    try {
      const res = await api.patch<{ settings: GuildSettings }>(
        `/api/guilds/${guildId}/settings`,
        { roleGiving: draft.roleGiving }
      );
      setOriginal(res.settings);
      setDraft(structuredClone(res.settings));
      notify('Role shorthand mappings saved');
    } catch (err) {
      notify((err as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const roleSlots: Array<{ key: keyof GuildSettings['roleGiving']; label: string; cmd: string }> = [
    { key: 'staffRoleId', label: 'Staff Role', cmd: '/staff' },
    { key: 'vipRoleId', label: 'VIP Role', cmd: '/vip' },
    { key: 'friendRoleId', label: 'Friend Role', cmd: '/friend' },
    { key: 'guestRoleId', label: 'Guest Role', cmd: '/guest' },
    { key: 'girlRoleId', label: 'Girl Role', cmd: '/girl' },
  ];

  return (
    <div className="space-y-6">
      <div>
        <div className="text-xs font-mono uppercase tracking-widest text-arc-cyan">
          Roles &amp; Economy
        </div>
        <h1 className="text-2xl font-display font-bold text-white mt-0.5">
          Shorthand Role Config &amp; Wealth Leaderboard
        </h1>
      </div>

      <div className="grid lg:grid-cols-2 gap-5">
        {/* Role Giving */}
        {draft && (
          <HudCard reticle className="p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Tags className="w-4 h-4 text-arc-cyan" />
              <h2 className="font-display font-semibold text-base text-white">
                Role Shorthand Mappings
              </h2>
            </div>

            <div className="space-y-3">
              {roleSlots.map((slot) => (
                <div key={slot.key} className="grid grid-cols-3 items-center gap-3">
                  <div>
                    <div className="text-xs font-medium text-slate-200">{slot.label}</div>
                    <div className="text-[10px] font-mono text-arc-cyan">{slot.cmd}</div>
                  </div>
                  <select
                    value={(draft.roleGiving[slot.key] as string | null) || ''}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        roleGiving: {
                          ...draft.roleGiving,
                          [slot.key]: e.target.value || null,
                        },
                      })
                    }
                    className="col-span-2 rounded-lg bg-obsidian-950/80 border border-white/10 px-3 py-2 text-xs text-white"
                  >
                    <option value="">Not mapped</option>
                    {roles.map((r) => (
                      <option key={r.id} value={r.id}>
                        @{r.name}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>

            <div className="pt-2 border-t border-white/10">
              <HudToggle
                label="Log Role Assignments"
                description="Post an embed to mod-logs whenever a shorthand role is given or removed."
                checked={draft.roleGiving.logActions}
                onChange={(v) =>
                  setDraft({
                    ...draft,
                    roleGiving: { ...draft.roleGiving, logActions: v },
                  })
                }
              />
            </div>
          </HudCard>
        )}

        {/* Economy Leaderboard */}
        <HudCard className="p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Coins className="w-4 h-4 text-amber-400" />
              <h2 className="font-display font-semibold text-base text-white">
                Economy Leaderboard
              </h2>
            </div>
            <StatusBadge label="TOP BALANCES" tone="amber" />
          </div>

          <div className="space-y-2.5">
            {leaderboard.map((u, idx) => (
              <div
                key={u.userId}
                className="flex items-center justify-between px-3.5 py-2.5 rounded-lg bg-obsidian-950/70 border border-white/10 text-xs"
              >
                <div className="flex items-center gap-3">
                  <span className="font-mono text-slate-400 w-5">
                    {idx === 0 ? <Crown className="w-4 h-4 text-amber-400" /> : `#${idx + 1}`}
                  </span>
                  <div>
                    <div className="font-medium text-white">
                      {u.username || u.userId}
                    </div>
                    <div className="text-[10px] font-mono text-slate-400">
                      Streak: {u.dailyStreak}d • Games: {u.gamesPlayed}
                    </div>
                  </div>
                </div>
                <div className="text-right font-mono">
                  <div className="text-arc-cyan font-semibold">
                    {(u.wallet + u.bank).toLocaleString()} 🪙
                  </div>
                  <div className="text-[10px] text-slate-400">
                    W: {u.wallet.toLocaleString()} | B: {u.bank.toLocaleString()}
                  </div>
                </div>
              </div>
            ))}
            {leaderboard.length === 0 && (
              <div className="py-8 text-center text-xs text-slate-400">
                No economy profiles recorded in this server yet.
              </div>
            )}
          </div>
        </HudCard>
      </div>

      <SaveBar
        dirty={dirty}
        saving={saving}
        onSave={saveRoleConfig}
        onReset={() => original && setDraft(structuredClone(original))}
      />
    </div>
  );
};
