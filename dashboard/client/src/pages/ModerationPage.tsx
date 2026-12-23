import React, { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Plus, Search, ShieldAlert, X } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { GuildSettings, Infraction } from '../types/friday';
import { HudCard, HudToggle, SaveBar, StatusBadge } from '../components/ui/HudPrimitives';

const CASE_TYPES = ['ALL', 'BAN', 'TEMPBAN', 'KICK', 'MUTE', 'WARN', 'UNBAN', 'UNMUTE'];

export const ModerationPage: React.FC = () => {
  const { guildId } = useParams();
  const { notify, resourcesByGuild } = useAuth();
  const channels = resourcesByGuild[guildId || '']?.channels.filter((c) => c.type === 0) ?? [];

  const [infractions, setInfractions] = useState<Infraction[]>([]);
  const [filterType, setFilterType] = useState('ALL');
  const [search, setSearch] = useState('');
  const [selectedCase, setSelectedCase] = useState<Infraction | null>(null);
  const [editReason, setEditReason] = useState('');

  const [settings, setSettings] = useState<GuildSettings | null>(null);
  const [draft, setDraft] = useState<GuildSettings | null>(null);
  const [newPreset, setNewPreset] = useState('');
  const [saving, setSaving] = useState(false);

  const fetchCases = useCallback(async () => {
    if (!guildId) return;
    const params = new URLSearchParams();
    if (filterType !== 'ALL') params.set('type', filterType);
    if (search.trim()) params.set('search', search.trim());
    const data = await api.get<{ infractions: Infraction[] }>(
      `/api/guilds/${guildId}/infractions?${params.toString()}`
    );
    setInfractions(data.infractions);
  }, [guildId, filterType, search]);

  useEffect(() => {
    fetchCases().catch((err) => notify(err.message, 'error'));
  }, [fetchCases, notify]);

  useEffect(() => {
    if (!guildId) return;
    api
      .get<{ settings: GuildSettings }>(`/api/guilds/${guildId}/overview`)
      .then((res) => {
        setSettings(res.settings);
        setDraft(structuredClone(res.settings));
      })
      .catch((err) => notify(err.message, 'error'));
  }, [guildId, notify]);

  const openInspector = (inf: Infraction) => {
    setSelectedCase(inf);
    setEditReason(inf.reason);
  };

  const updateCase = async (active?: boolean) => {
    if (!guildId || !selectedCase) return;
    try {
      const res = await api.patch<{ infraction: Infraction }>(
        `/api/guilds/${guildId}/infractions/${selectedCase.caseId}`,
        {
          reason: editReason,
          ...(typeof active === 'boolean' ? { active } : {}),
        }
      );
      setSelectedCase(res.infraction);
      setInfractions((prev) =>
        prev.map((i) => (i.caseId === res.infraction.caseId ? res.infraction : i))
      );
      notify(`Case #${res.infraction.caseId} updated`);
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  };

  const dirty =
    Boolean(settings && draft) &&
    (settings!.modLogChannelId !== draft!.modLogChannelId ||
      settings!.notifyOnPunish !== draft!.notifyOnPunish ||
      settings!.modRolePosition !== draft!.modRolePosition ||
      JSON.stringify(settings!.reasonPresets) !== JSON.stringify(draft!.reasonPresets));

  const saveModSettings = async () => {
    if (!guildId || !draft) return;
    setSaving(true);
    try {
      const res = await api.patch<{ settings: GuildSettings }>(
        `/api/guilds/${guildId}/settings`,
        {
          modLogChannelId: draft.modLogChannelId,
          notifyOnPunish: draft.notifyOnPunish,
          modRolePosition: draft.modRolePosition,
          reasonPresets: draft.reasonPresets,
        }
      );
      setSettings(res.settings);
      setDraft(structuredClone(res.settings));
      notify('Moderation configuration saved');
    } catch (err) {
      notify((err as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <div className="text-xs font-mono uppercase tracking-widest text-arc-cyan">
          Moderation &amp; Audit
        </div>
        <h1 className="text-2xl font-display font-bold text-white mt-0.5">
          Cases &amp; Enforcement Rules
        </h1>
      </div>

      {/* Cases Table */}
      <HudCard reticle className="p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {CASE_TYPES.map((t) => (
              <button
                key={t}
                onClick={() => setFilterType(t)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-mono transition border ${
                  filterType === t
                    ? 'bg-arc-cyan/20 text-arc-cyan border-arc-cyan/40'
                    : 'bg-obsidian-950/60 text-slate-400 border-white/10 hover:text-white'
                }`}
              >
                {t}
              </button>
            ))}
          </div>

          <div className="relative w-full md:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search case #, user, reason..."
              className="w-full rounded-lg bg-obsidian-950/80 border border-white/10 pl-8 pr-3 py-1.5 text-xs text-white placeholder-slate-500 outline-none focus:border-arc-cyan/50"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-white/10 text-slate-400 font-mono uppercase">
                <th className="py-2.5 pr-4">Case</th>
                <th className="py-2.5 pr-4">Type</th>
                <th className="py-2.5 pr-4">Target</th>
                <th className="py-2.5 pr-4">Moderator</th>
                <th className="py-2.5 pr-4">Status</th>
                <th className="py-2.5">Reason</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {infractions.map((inf) => (
                <tr
                  key={inf.caseId}
                  onClick={() => openInspector(inf)}
                  className="hover:bg-arc-cyan/[0.04] cursor-pointer transition"
                >
                  <td className="py-3 pr-4 font-mono text-arc-cyan">#{inf.caseId}</td>
                  <td className="py-3 pr-4">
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
                  <td className="py-3 pr-4 text-slate-100 font-medium">{inf.targetTag}</td>
                  <td className="py-3 pr-4 text-slate-400">{inf.moderatorTag}</td>
                  <td className="py-3 pr-4">
                    <StatusBadge
                      label={inf.active ? 'ACTIVE' : 'RESOLVED'}
                      tone={inf.active ? 'emerald' : 'slate'}
                    />
                  </td>
                  <td className="py-3 text-slate-300 max-w-sm truncate">{inf.reason}</td>
                </tr>
              ))}
              {infractions.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400">
                    No matching cases found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </HudCard>

      {/* Moderation Config */}
      {draft && (
        <HudCard className="p-5 space-y-5">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-arc-cyan" />
            <h2 className="font-display font-semibold text-base text-white">
              Moderation Settings
            </h2>
          </div>

          <div className="grid md:grid-cols-2 gap-5">
            <div>
              <label className="block text-xs font-mono uppercase text-slate-400 mb-1.5">
                Mod-Log Channel
              </label>
              <select
                value={draft.modLogChannelId || ''}
                onChange={(e) =>
                  setDraft({ ...draft, modLogChannelId: e.target.value || null })
                }
                className="w-full rounded-lg bg-obsidian-950/80 border border-white/10 px-3 py-2 text-xs text-white outline-none focus:border-arc-cyan/50"
              >
                <option value="">Not configured</option>
                {channels.map((ch) => (
                  <option key={ch.id} value={ch.id}>
                    #{ch.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-mono uppercase text-slate-400 mb-1.5">
                Minimum Mod Role Position ({draft.modRolePosition})
              </label>
              <input
                type="range"
                min={1}
                max={30}
                value={draft.modRolePosition}
                onChange={(e) =>
                  setDraft({ ...draft, modRolePosition: Number(e.target.value) })
                }
                className="w-full accent-arc-cyan"
              />
            </div>
          </div>

          <HudToggle
            label="DM User on Punishment"
            description="Send an automated direct message with case reason and duration when punished."
            checked={draft.notifyOnPunish}
            onChange={(v) => setDraft({ ...draft, notifyOnPunish: v })}
          />

          <div>
            <label className="block text-xs font-mono uppercase text-slate-400 mb-2">
              Reason Presets
            </label>
            <div className="flex flex-wrap gap-2 mb-3">
              {draft.reasonPresets.map((preset) => (
                <span
                  key={preset}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-obsidian-950/80 border border-white/10 text-xs text-slate-200"
                >
                  {preset}
                  <button
                    type="button"
                    onClick={() =>
                      setDraft({
                        ...draft,
                        reasonPresets: draft.reasonPresets.filter((p) => p !== preset),
                      })
                    }
                    className="text-slate-400 hover:text-red-400"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
            <div className="flex gap-2 max-w-sm">
              <input
                value={newPreset}
                onChange={(e) => setNewPreset(e.target.value)}
                placeholder="Add preset reason..."
                className="flex-1 rounded-lg bg-obsidian-950/80 border border-white/10 px-3 py-1.5 text-xs text-white outline-none focus:border-arc-cyan/50"
              />
              <button
                type="button"
                onClick={() => {
                  const trimmed = newPreset.trim();
                  if (!trimmed || draft.reasonPresets.includes(trimmed)) return;
                  setDraft({ ...draft, reasonPresets: [...draft.reasonPresets, trimmed] });
                  setNewPreset('');
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-arc-cyan/15 text-arc-cyan border border-arc-cyan/30 text-xs font-medium hover:bg-arc-cyan hover:text-slate-950 transition"
              >
                <Plus className="w-3.5 h-3.5" /> Add
              </button>
            </div>
          </div>
        </HudCard>
      )}

      <SaveBar
        dirty={dirty}
        saving={saving}
        onSave={saveModSettings}
        onReset={() => settings && setDraft(structuredClone(settings))}
      />

      {/* Slide-over Case Inspector */}
      {selectedCase && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-sm"
          onClick={() => setSelectedCase(null)}
        >
          <div
            className="w-full max-w-md h-full bg-obsidian-950 border-l border-arc-cyan/30 p-6 flex flex-col justify-between overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-5">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs font-mono text-arc-cyan">CASE INSPECTOR</div>
                  <h3 className="text-xl font-display font-bold text-white">
                    Case #{selectedCase.caseId}
                  </h3>
                </div>
                <button
                  onClick={() => setSelectedCase(null)}
                  className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/5"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-lg bg-obsidian-900 border border-white/10">
                  <div className="text-slate-400 font-mono">TARGET</div>
                  <div className="text-white font-medium mt-1">{selectedCase.targetTag}</div>
                </div>
                <div className="p-3 rounded-lg bg-obsidian-900 border border-white/10">
                  <div className="text-slate-400 font-mono">MODERATOR</div>
                  <div className="text-white font-medium mt-1">{selectedCase.moderatorTag}</div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-mono uppercase text-slate-400 mb-1.5">
                  Case Reason
                </label>
                <textarea
                  rows={4}
                  value={editReason}
                  onChange={(e) => setEditReason(e.target.value)}
                  className="w-full rounded-lg bg-obsidian-900 border border-white/10 p-3 text-xs text-white outline-none focus:border-arc-cyan/50"
                />
              </div>
            </div>

            <div className="flex items-center gap-3 pt-4 border-t border-white/10">
              <button
                onClick={() => updateCase(!selectedCase.active)}
                className="flex-1 px-4 py-2 rounded-lg border border-white/15 text-xs font-semibold text-slate-200 hover:bg-white/5 transition"
              >
                {selectedCase.active ? 'Mark Resolved' : 'Re-open Case'}
              </button>
              <button
                onClick={() => updateCase()}
                className="flex-1 px-4 py-2 rounded-lg bg-arc-cyan text-slate-950 text-xs font-semibold hover:bg-cyan-300 transition"
              >
                Save Reason
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
