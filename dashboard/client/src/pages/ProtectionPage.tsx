import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Flame, Plus, ShieldAlert, ShieldCheck, Trash2 } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { ProtectionSettings } from '../types/friday';
import { HudCard, HudToggle, SaveBar, StatusBadge } from '../components/ui/HudPrimitives';

export const ProtectionPage: React.FC = () => {
  const { guildId } = useParams();
  const { notify } = useAuth();
  const [tab, setTab] = useState<'antinuke' | 'antispam' | 'blacklist'>('antinuke');
  const [original, setOriginal] = useState<ProtectionSettings | null>(null);
  const [draft, setDraft] = useState<ProtectionSettings | null>(null);
  const [saving, setSaving] = useState(false);

  const [newWord, setNewWord] = useState('');
  const [newSeverity, setNewSeverity] = useState<'low' | 'medium' | 'high' | 'critical'>('medium');
  const [newAction, setNewAction] = useState<'delete' | 'warn' | 'mute' | 'kick' | 'ban'>('delete');

  useEffect(() => {
    if (!guildId) return;
    api
      .get<{ protection: ProtectionSettings }>(`/api/guilds/${guildId}/protection`)
      .then((res) => {
        setOriginal(res.protection);
        setDraft(structuredClone(res.protection));
      })
      .catch((err) => notify(err.message, 'error'));
  }, [guildId, notify]);

  const dirty =
    Boolean(original && draft) && JSON.stringify(original) !== JSON.stringify(draft);

  const handleSave = async () => {
    if (!guildId || !draft) return;
    setSaving(true);
    try {
      const res = await api.patch<{ protection: ProtectionSettings }>(
        `/api/guilds/${guildId}/protection`,
        draft
      );
      setOriginal(res.protection);
      setDraft(structuredClone(res.protection));
      notify('Protection matrix synchronized');
    } catch (err) {
      notify((err as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  if (!draft) {
    return <div className="h-48 rounded-xl bg-obsidian-900/60 animate-pulse" />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="text-xs font-mono uppercase tracking-widest text-arc-cyan">
            Protection Matrix
          </div>
          <h1 className="text-2xl font-display font-bold text-white mt-0.5">
            Anti-Nuke, Anti-Spam &amp; Blacklist
          </h1>
        </div>

        <div className="flex gap-1.5 p-1 rounded-xl bg-obsidian-900/90 border border-white/10">
          {(
            [
              { id: 'antinuke', label: 'Anti-Nuke' },
              { id: 'antispam', label: 'Anti-Spam' },
              { id: 'blacklist', label: 'Word Blacklist' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition ${
                tab === t.id
                  ? 'bg-arc-cyan text-slate-950 font-semibold shadow-hud-cyan'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Anti-Nuke */}
      {tab === 'antinuke' && (
        <div className="space-y-5">
          <HudCard reticle className="p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="w-5 h-5 text-arc-cyan" />
                <div>
                  <h2 className="font-display font-semibold text-base text-white">
                    Structural Anti-Nuke Shield
                  </h2>
                  <p className="text-xs text-slate-400">
                    Detects mass channel/role deletions, bans, webhooks, and rogue bot adds.
                  </p>
                </div>
              </div>
              <HudToggle
                checked={draft.antiNuke.enabled}
                onChange={(v) =>
                  setDraft({ ...draft, antiNuke: { ...draft.antiNuke, enabled: v } })
                }
              />
            </div>

            <div className="grid sm:grid-cols-2 gap-4 pt-2">
              <div>
                <label className="block text-xs font-mono uppercase text-slate-400 mb-1.5">
                  Automated Punishment
                </label>
                <select
                  value={draft.antiNuke.punishment}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      antiNuke: {
                        ...draft.antiNuke,
                        punishment: e.target.value as 'ban' | 'kick' | 'strip_roles',
                      },
                    })
                  }
                  className="w-full rounded-lg bg-obsidian-950/80 border border-white/10 px-3 py-2 text-xs text-white outline-none focus:border-arc-cyan/50"
                >
                  <option value="strip_roles">Strip Dangerous Roles</option>
                  <option value="kick">Kick Attacker</option>
                  <option value="ban">Ban Attacker</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-mono uppercase text-slate-400 mb-1.5">
                  Whitelisted User IDs (comma-separated)
                </label>
                <input
                  value={draft.antiNuke.whitelist.join(', ')}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      antiNuke: {
                        ...draft.antiNuke,
                        whitelist: e.target.value
                          .split(',')
                          .map((s) => s.trim())
                          .filter(Boolean),
                      },
                    })
                  }
                  className="w-full rounded-lg bg-obsidian-950/80 border border-white/10 px-3 py-2 text-xs font-mono text-white outline-none focus:border-arc-cyan/50"
                />
              </div>
            </div>
          </HudCard>

          <HudCard className="p-5">
            <h3 className="font-display font-semibold text-sm text-white mb-4">
              Sliding-Window Thresholds
            </h3>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {Object.entries(draft.antiNuke.thresholds).map(([key, th]) => (
                <div
                  key={key}
                  className="p-3.5 rounded-lg bg-obsidian-950/70 border border-white/10 space-y-2"
                >
                  <div className="text-xs font-mono text-arc-cyan">{key}</div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <span className="text-[10px] text-slate-400">Max Events</span>
                      <input
                        type="number"
                        min={1}
                        value={th.count}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            antiNuke: {
                              ...draft.antiNuke,
                              thresholds: {
                                ...draft.antiNuke.thresholds,
                                [key]: { ...th, count: Number(e.target.value) },
                              },
                            },
                          })
                        }
                        className="w-full mt-1 rounded bg-obsidian-900 border border-white/10 px-2 py-1 text-xs text-white"
                      />
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400">Window (sec)</span>
                      <input
                        type="number"
                        min={1}
                        value={Math.round(th.window / 1000)}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            antiNuke: {
                              ...draft.antiNuke,
                              thresholds: {
                                ...draft.antiNuke.thresholds,
                                [key]: { ...th, window: Number(e.target.value) * 1000 },
                              },
                            },
                          })
                        }
                        className="w-full mt-1 rounded bg-obsidian-900 border border-white/10 px-2 py-1 text-xs text-white"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </HudCard>
        </div>
      )}

      {/* Anti-Spam */}
      {tab === 'antispam' && (
        <div className="space-y-5">
          <HudCard reticle className="p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Flame className="w-5 h-5 text-amber-400" />
                <div>
                  <h2 className="font-display font-semibold text-base text-white">
                    Anti-Spam &amp; Flood Engine
                  </h2>
                  <p className="text-xs text-slate-400">
                    Blocks message floods, duplicate copy-paste, mention spam, and invite links.
                  </p>
                </div>
              </div>
              <HudToggle
                checked={draft.antiSpam.enabled}
                onChange={(v) =>
                  setDraft({ ...draft, antiSpam: { ...draft.antiSpam, enabled: v } })
                }
              />
            </div>

            <div className="grid sm:grid-cols-2 gap-4 pt-2">
              <HudToggle
                label="Auto-Delete Offending Messages"
                checked={draft.antiSpam.deleteMessages}
                onChange={(v) =>
                  setDraft({ ...draft, antiSpam: { ...draft.antiSpam, deleteMessages: v } })
                }
              />
              <HudToggle
                label="Block Discord Invite Links"
                checked={draft.antiSpam.thresholds.inviteLinks}
                onChange={(v) =>
                  setDraft({
                    ...draft,
                    antiSpam: {
                      ...draft.antiSpam,
                      thresholds: { ...draft.antiSpam.thresholds, inviteLinks: v },
                    },
                  })
                }
              />
            </div>

            <div className="grid sm:grid-cols-3 gap-4 pt-2">
              <div>
                <label className="text-xs text-slate-400">Max Mentions / Msg</label>
                <input
                  type="number"
                  value={draft.antiSpam.thresholds.mentionsPerMsg}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      antiSpam: {
                        ...draft.antiSpam,
                        thresholds: {
                          ...draft.antiSpam.thresholds,
                          mentionsPerMsg: Number(e.target.value),
                        },
                      },
                    })
                  }
                  className="w-full mt-1 rounded-lg bg-obsidian-950/80 border border-white/10 px-3 py-1.5 text-xs text-white"
                />
              </div>
              <div>
                <label className="text-xs text-slate-400">Max Links / Msg</label>
                <input
                  type="number"
                  value={draft.antiSpam.thresholds.linksPerMsg}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      antiSpam: {
                        ...draft.antiSpam,
                        thresholds: {
                          ...draft.antiSpam.thresholds,
                          linksPerMsg: Number(e.target.value),
                        },
                      },
                    })
                  }
                  className="w-full mt-1 rounded-lg bg-obsidian-950/80 border border-white/10 px-3 py-1.5 text-xs text-white"
                />
              </div>
              <div>
                <label className="text-xs text-slate-400">Max Emojis / Msg</label>
                <input
                  type="number"
                  value={draft.antiSpam.thresholds.emojisPerMsg}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      antiSpam: {
                        ...draft.antiSpam,
                        thresholds: {
                          ...draft.antiSpam.thresholds,
                          emojisPerMsg: Number(e.target.value),
                        },
                      },
                    })
                  }
                  className="w-full mt-1 rounded-lg bg-obsidian-950/80 border border-white/10 px-3 py-1.5 text-xs text-white"
                />
              </div>
            </div>
          </HudCard>

          <HudCard className="p-5">
            <h3 className="font-display font-semibold text-sm text-white mb-3">
              Escalating Punishment Ladder
            </h3>
            <div className="space-y-2">
              {draft.antiSpam.punishments.map((step, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between px-3.5 py-2.5 rounded-lg bg-obsidian-950/70 border border-white/10 text-xs"
                >
                  <span className="font-mono text-slate-300">
                    Infraction #{step.infractions}
                  </span>
                  <div className="flex items-center gap-3">
                    <StatusBadge
                      label={step.type.toUpperCase()}
                      tone={
                        step.type === 'ban'
                          ? 'crimson'
                          : step.type === 'mute'
                          ? 'amber'
                          : 'blurple'
                      }
                    />
                    <span className="font-mono text-slate-400">
                      {step.duration ? `${Math.round(step.duration / 60000)}m` : '—'}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </HudCard>
        </div>
      )}

      {/* Word Blacklist */}
      {tab === 'blacklist' && (
        <HudCard reticle className="p-5 space-y-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <ShieldAlert className="w-5 h-5 text-red-400" />
              <div>
                <h2 className="font-display font-semibold text-base text-white">
                  Word &amp; Pattern Blacklist
                </h2>
                <p className="text-xs text-slate-400">
                  Filter toxic terms, scam domains, and regex patterns with per-entry actions.
                </p>
              </div>
            </div>
            <HudToggle
              checked={draft.wordBlacklist.enabled}
              onChange={(v) =>
                setDraft({ ...draft, wordBlacklist: { ...draft.wordBlacklist, enabled: v } })
              }
            />
          </div>

          <div className="grid sm:grid-cols-4 gap-2.5">
            <input
              value={newWord}
              onChange={(e) => setNewWord(e.target.value)}
              placeholder="Word or pattern..."
              className="sm:col-span-2 rounded-lg bg-obsidian-950/80 border border-white/10 px-3 py-2 text-xs text-white outline-none focus:border-arc-cyan/50"
            />
            <select
              value={newSeverity}
              onChange={(e) =>
                setNewSeverity(e.target.value as 'low' | 'medium' | 'high' | 'critical')
              }
              className="rounded-lg bg-obsidian-950/80 border border-white/10 px-3 py-2 text-xs text-white"
            >
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="critical">Critical</option>
            </select>
            <div className="flex gap-2">
              <select
                value={newAction}
                onChange={(e) =>
                  setNewAction(e.target.value as 'delete' | 'warn' | 'mute' | 'kick' | 'ban')
                }
                className="flex-1 rounded-lg bg-obsidian-950/80 border border-white/10 px-2 py-2 text-xs text-white"
              >
                <option value="delete">Delete</option>
                <option value="warn">Warn</option>
                <option value="mute">Mute</option>
                <option value="kick">Kick</option>
                <option value="ban">Ban</option>
              </select>
              <button
                type="button"
                onClick={() => {
                  const pattern = newWord.trim();
                  if (!pattern) return;
                  setDraft({
                    ...draft,
                    wordBlacklist: {
                      ...draft.wordBlacklist,
                      entries: [
                        {
                          pattern,
                          matchType: 'contains',
                          severity: newSeverity,
                          action: newAction,
                          duration: null,
                          addedBy: 'dashboard',
                        },
                        ...draft.wordBlacklist.entries,
                      ],
                    },
                  });
                  setNewWord('');
                }}
                className="px-3 rounded-lg bg-arc-cyan text-slate-950 font-semibold text-xs hover:bg-cyan-300 transition"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="space-y-2">
            {draft.wordBlacklist.entries.map((entry, idx) => (
              <div
                key={entry.pattern + idx}
                className="flex items-center justify-between px-3.5 py-2.5 rounded-lg bg-obsidian-950/70 border border-white/10 text-xs"
              >
                <div className="flex items-center gap-3">
                  <code className="text-arc-cyan font-mono">{entry.pattern}</code>
                  <StatusBadge label={entry.severity} tone={entry.severity === 'critical' ? 'crimson' : 'amber'} />
                  <StatusBadge label={entry.action} tone="blurple" />
                </div>
                <button
                  onClick={() =>
                    setDraft({
                      ...draft,
                      wordBlacklist: {
                        ...draft.wordBlacklist,
                        entries: draft.wordBlacklist.entries.filter((_, i) => i !== idx),
                      },
                    })
                  }
                  className="p-1.5 text-slate-400 hover:text-red-400 transition"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </HudCard>
      )}

      <SaveBar
        dirty={dirty}
        saving={saving}
        onSave={handleSave}
        onReset={() => original && setDraft(structuredClone(original))}
      />
    </div>
  );
};
