import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  CheckCircle2,
  MessageSquareHeart,
  Plus,
  Send,
  ShieldCheck,
  Sparkles,
  Ticket,
  Trash2,
} from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { GuildSettings, TicketItem } from '../types/friday';
import { HudCard, HudToggle, SaveBar, StatusBadge } from '../components/ui/HudPrimitives';
import { PremiumBadge, PremiumGate } from '../components/ui/PremiumGate';

export const CommunityPage: React.FC = () => {
  const { guildId } = useParams();
  const { notify, resourcesByGuild, guilds } = useAuth();
  const allChannels = resourcesByGuild[guildId || '']?.channels ?? [];
  const channels = allChannels.filter((c) => c.type === 0);
  const categoryChannels = allChannels.filter((c) => c.type === 4);
  const roles = resourcesByGuild[guildId || '']?.roles ?? [];
  const guild = guilds.find((g) => g.id === guildId);

  const [tab, setTab] = useState<'welcome' | 'tickets' | 'verification' | 'engagement'>('welcome');
  const [original, setOriginal] = useState<GuildSettings | null>(null);
  const [draft, setDraft] = useState<GuildSettings | null>(null);
  const [premiumTier, setPremiumTier] = useState<string>('free');
  const [tickets, setTickets] = useState<TicketItem[]>([]);
  const [saving, setSaving] = useState(false);

  // Ticket Builder local panel copy & new category form
  const [panelTitle, setPanelTitle] = useState('🎫 Support Ticket Desk');
  const [panelDescription, setPanelDescription] = useState(
    'Need help from our team? Select a category below to open a private support ticket.'
  );
  const [panelColor, setPanelColor] = useState('#00E5FF');
  const [deployingPanel, setDeployingPanel] = useState(false);
  const [newCatEmoji, setNewCatEmoji] = useState('🎫');
  const [newCatName, setNewCatName] = useState('');
  const [newCatDesc, setNewCatDesc] = useState('');
  const [newCatRoleId, setNewCatRoleId] = useState('');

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

    api
      .get<{ tickets: TicketItem[] }>(`/api/guilds/${guildId}/tickets`)
      .then((res) => setTickets(res.tickets))
      .catch(() => {});
  }, [guildId, notify]);

  const dirty = Boolean(original && draft) && JSON.stringify(original) !== JSON.stringify(draft);

  const handleSave = async () => {
    if (!guildId || !draft) return;
    setSaving(true);
    try {
      const res = await api.patch<{ settings: GuildSettings }>(
        `/api/guilds/${guildId}/settings`,
        {
          welcome: draft.welcome,
          branding: draft.branding,
          tickets: draft.tickets,
          verification: draft.verification,
          starboard: draft.starboard,
          suggestions: draft.suggestions,
          autoRole: draft.autoRole,
          joinToCreate: draft.joinToCreate,
          auditLogs: draft.auditLogs,
        }
      );
      setOriginal(res.settings);
      setDraft(structuredClone(res.settings));
      notify('Community settings updated');
    } catch (err) {
      notify((err as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const updateTicketStatus = async (ticketId: string, status: 'open' | 'closed') => {
    if (!guildId) return;
    try {
      const res = await api.patch<{ ticket: TicketItem }>(
        `/api/guilds/${guildId}/tickets/${ticketId}`,
        { status }
      );
      setTickets((prev) => prev.map((t) => (t._id === ticketId ? res.ticket : t)));
      notify(`Ticket #${res.ticket.ticketNumber} marked ${status}`);
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  };

  const isPremium = premiumTier !== 'free';

  if (!draft) return <div className="h-48 rounded-xl bg-obsidian-900/60 animate-pulse" />;

  const previewDescription = draft.welcome.description
    .replace(/\{user\}/g, '@NewMember')
    .replace(/\{server\}/g, guild?.name || 'Discord Server')
    .replace(/\{memberCount\}/g, String(guild?.memberCount ?? 1024));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="text-xs font-mono uppercase tracking-widest text-arc-cyan">
            Community Hub
          </div>
          <h1 className="text-2xl font-display font-bold text-white mt-0.5">
            Welcome, Tickets, Verification &amp; Engagement
          </h1>
        </div>

        <div className="flex flex-wrap gap-1.5 p-1 rounded-xl bg-obsidian-900/90 border border-white/10">
          {(
            [
              { id: 'welcome', label: 'Welcome & Embed' },
              { id: 'tickets', label: 'Tickets' },
              { id: 'verification', label: 'Verification' },
              { id: 'engagement', label: 'Engagement' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${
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

      {/* Welcome & Live Discord Embed Preview */}
      {tab === 'welcome' && (
        <div className="grid lg:grid-cols-2 gap-5">
          <HudCard reticle className="p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <MessageSquareHeart className="w-4 h-4 text-arc-cyan" />
                <h2 className="font-display font-semibold text-base text-white">
                  Welcome Configuration
                </h2>
              </div>
              <HudToggle
                checked={draft.welcome.enabled}
                onChange={(v) =>
                  setDraft({ ...draft, welcome: { ...draft.welcome, enabled: v } })
                }
              />
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-mono text-slate-400">Welcome Channel</label>
                <select
                  value={draft.welcome.channelId || ''}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      welcome: { ...draft.welcome, channelId: e.target.value || null },
                    })
                  }
                  className="w-full mt-1 rounded-lg bg-obsidian-950/80 border border-white/10 px-3 py-2 text-xs text-white"
                >
                  <option value="">Select channel...</option>
                  {channels.map((ch) => (
                    <option key={ch.id} value={ch.id}>
                      #{ch.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-mono text-slate-400">Accent Color</label>
                <div className="flex gap-2 mt-1">
                  <input
                    type="color"
                    value={draft.welcome.color}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        welcome: { ...draft.welcome, color: e.target.value },
                      })
                    }
                    className="h-9 w-11 rounded bg-transparent border border-white/10 cursor-pointer"
                  />
                  <input
                    value={draft.welcome.color}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        welcome: { ...draft.welcome, color: e.target.value },
                      })
                    }
                    className="flex-1 rounded-lg bg-obsidian-950/80 border border-white/10 px-3 py-2 text-xs font-mono text-white"
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="text-xs font-mono text-slate-400">Embed Title</label>
              <input
                value={draft.welcome.title}
                onChange={(e) =>
                  setDraft({ ...draft, welcome: { ...draft.welcome, title: e.target.value } })
                }
                className="w-full mt-1 rounded-lg bg-obsidian-950/80 border border-white/10 px-3 py-2 text-xs text-white"
              />
            </div>

            <div>
              <label className="text-xs font-mono text-slate-400">
                Description (supports {'{user}'}, {'{server}'}, {'{memberCount}'})
              </label>
              <textarea
                rows={4}
                value={draft.welcome.description}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    welcome: { ...draft.welcome, description: e.target.value },
                  })
                }
                className="w-full mt-1 rounded-lg bg-obsidian-950/80 border border-white/10 p-3 text-xs text-white"
              />
            </div>

            <PremiumGate
              unlocked={isPremium}
              featureName="Components V2 & Custom Branding"
              description="Custom footer branding and Components V2 welcome containers require Guild Premium."
            >
              <div className="space-y-3 pt-2 border-t border-white/10">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono text-slate-400">Custom Footer Text</span>
                  <PremiumBadge />
                </div>
                <input
                  value={draft.branding.footerText}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      branding: { ...draft.branding, footerText: e.target.value },
                    })
                  }
                  className="w-full rounded-lg bg-obsidian-950/80 border border-white/10 px-3 py-2 text-xs text-white"
                />
                <HudToggle
                  label="Use Components V2 Container"
                  description="Render welcome card using Discord's modern V2 container layout."
                  checked={draft.welcome.useV2}
                  onChange={(v) =>
                    setDraft({ ...draft, welcome: { ...draft.welcome, useV2: v } })
                  }
                />
              </div>
            </PremiumGate>
          </HudCard>

          {/* Live Discord Embed Preview */}
          <HudCard className="p-5 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono uppercase text-arc-cyan">
                Live Discord Preview
              </span>
              <StatusBadge label={draft.welcome.useV2 ? 'COMPONENTS V2' : 'EMBED'} tone="blurple" />
            </div>

            <div className="p-4 rounded-xl bg-[#313338] border border-white/10 space-y-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-full bg-arc-cyan/20 border border-arc-cyan/50 flex items-center justify-center text-xs font-bold text-arc-cyan">
                  FR
                </div>
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-sm font-semibold text-white">F.R.I.D.A.Y</span>
                    <span className="px-1 py-0.2 rounded bg-[#5865F2] text-[10px] font-semibold text-white">
                      APP
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-400">Today at 12:00 PM</div>
                </div>
              </div>

              <div
                className="rounded-lg bg-[#2B2D31] p-4 border-l-4 space-y-2"
                style={{ borderLeftColor: draft.welcome.color || '#5865F2' }}
              >
                <div className="font-semibold text-sm text-white">
                  {draft.welcome.title.replace(/\{server\}/g, guild?.name || 'Discord Server')}
                </div>
                <p className="text-xs text-slate-200 whitespace-pre-wrap leading-relaxed">
                  {previewDescription}
                </p>
                <div className="pt-2 text-[10px] text-slate-400 border-t border-white/5">
                  {draft.branding.footerText || 'F.R.I.D.A.Y'}
                </div>
              </div>
            </div>
          </HudCard>
        </div>
      )}

      {/* Tickets & Ticket Panel Builder */}
      {tab === 'tickets' && (
        <div className="space-y-5">
          {/* Core Ticket Config */}
          <HudCard reticle className="p-5 space-y-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Ticket className="w-5 h-5 text-arc-cyan" />
                <div>
                  <h2 className="font-display font-semibold text-base text-white">
                    Ticket Builder &amp; Support Desk
                  </h2>
                  <p className="text-xs text-slate-400">
                    Configure channels, support roles, categories, and deploy an interactive ticket panel.
                  </p>
                </div>
              </div>
              <HudToggle
                checked={draft.tickets.enabled}
                onChange={(v) =>
                  setDraft({ ...draft, tickets: { ...draft.tickets, enabled: v } })
                }
              />
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="text-xs font-mono text-slate-400">Panel Channel</label>
                <select
                  value={draft.tickets.panelChannelId || ''}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      tickets: { ...draft.tickets, panelChannelId: e.target.value || null },
                    })
                  }
                  className="w-full mt-1 rounded-lg bg-obsidian-950/80 border border-white/10 px-3 py-2 text-xs text-white"
                >
                  <option value="">Select channel...</option>
                  {channels.map((ch) => (
                    <option key={ch.id} value={ch.id}>
                      #{ch.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-xs font-mono text-slate-400">Ticket Category</label>
                <select
                  value={draft.tickets.categoryId || ''}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      tickets: { ...draft.tickets, categoryId: e.target.value || null },
                    })
                  }
                  className="w-full mt-1 rounded-lg bg-obsidian-950/80 border border-white/10 px-3 py-2 text-xs text-white"
                >
                  <option value="">Select category...</option>
                  {categoryChannels.map((ch) => (
                    <option key={ch.id} value={ch.id}>
                      {ch.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-xs font-mono text-slate-400">Transcript Log Channel</label>
                <select
                  value={draft.tickets.logChannelId || ''}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      tickets: { ...draft.tickets, logChannelId: e.target.value || null },
                    })
                  }
                  className="w-full mt-1 rounded-lg bg-obsidian-950/80 border border-white/10 px-3 py-2 text-xs text-white"
                >
                  <option value="">Select channel...</option>
                  {channels.map((ch) => (
                    <option key={ch.id} value={ch.id}>
                      #{ch.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-xs font-mono text-slate-400">Default Support Role</label>
                <select
                  value={draft.tickets.supportRoleId || ''}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      tickets: { ...draft.tickets, supportRoleId: e.target.value || null },
                    })
                  }
                  className="w-full mt-1 rounded-lg bg-obsidian-950/80 border border-white/10 px-3 py-2 text-xs text-white"
                >
                  <option value="">Select role...</option>
                  {roles.map((r) => (
                    <option key={r.id} value={r.id}>
                      @{r.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid sm:grid-cols-3 gap-4 pt-1">
              <div>
                <label className="text-xs font-mono text-slate-400">Max Open / User</label>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={draft.tickets.maxOpenPerUser}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      tickets: { ...draft.tickets, maxOpenPerUser: Number(e.target.value) },
                    })
                  }
                  className="w-full mt-1 rounded-lg bg-obsidian-950/80 border border-white/10 px-3 py-2 text-xs text-white"
                />
              </div>
              <HudToggle
                label="DM HTML Transcript"
                checked={draft.tickets.dmTranscript}
                onChange={(v) =>
                  setDraft({ ...draft, tickets: { ...draft.tickets, dmTranscript: v } })
                }
              />
              <HudToggle
                label="Require Topic Modal"
                checked={draft.tickets.requireModal}
                onChange={(v) =>
                  setDraft({ ...draft, tickets: { ...draft.tickets, requireModal: v } })
                }
              />
            </div>
          </HudCard>

          {/* Interactive Ticket Panel & Category Builder */}
          <div className="grid lg:grid-cols-2 gap-5">
            <HudCard className="p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-display font-semibold text-sm text-white">
                  Ticket Categories ({draft.tickets.categories.length})
                </h3>
                <StatusBadge label="BUILDER" tone="cyan" />
              </div>

              {/* Add Category Form */}
              <div className="p-3.5 rounded-xl bg-obsidian-950/70 border border-white/10 space-y-2.5">
                <div className="grid grid-cols-5 gap-2">
                  <input
                    value={newCatEmoji}
                    onChange={(e) => setNewCatEmoji(e.target.value)}
                    placeholder="🎫"
                    className="rounded-lg bg-obsidian-900 border border-white/10 px-2.5 py-1.5 text-center text-xs text-white"
                  />
                  <input
                    value={newCatName}
                    onChange={(e) => setNewCatName(e.target.value)}
                    placeholder="Category name (e.g. Billing)"
                    className="col-span-4 rounded-lg bg-obsidian-900 border border-white/10 px-3 py-1.5 text-xs text-white outline-none focus:border-arc-cyan/50"
                  />
                </div>
                <div className="grid sm:grid-cols-2 gap-2">
                  <input
                    value={newCatDesc}
                    onChange={(e) => setNewCatDesc(e.target.value)}
                    placeholder="Short description..."
                    className="rounded-lg bg-obsidian-900 border border-white/10 px-3 py-1.5 text-xs text-white outline-none focus:border-arc-cyan/50"
                  />
                  <select
                    value={newCatRoleId}
                    onChange={(e) => setNewCatRoleId(e.target.value)}
                    className="rounded-lg bg-obsidian-900 border border-white/10 px-3 py-1.5 text-xs text-white"
                  >
                    <option value="">Default Support Role</option>
                    {roles.map((r) => (
                      <option key={r.id} value={r.id}>
                        @{r.name}
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="button"
                  disabled={!isPremium && draft.tickets.categories.length >= 2}
                  onClick={() => {
                    if (!isPremium && draft.tickets.categories.length >= 2) {
                      notify('Free servers are limited to 2 ticket categories. Upgrade to Premium for unlimited.', 'error');
                      return;
                    }
                    const name = newCatName.trim();
                    if (!name) return;
                    setDraft({
                      ...draft,
                      tickets: {
                        ...draft.tickets,
                        categories: [
                          ...draft.tickets.categories,
                          {
                            name,
                            emoji: newCatEmoji.trim() || '🎫',
                            description: newCatDesc.trim() || 'Open a ticket in this category',
                            supportRoleId: newCatRoleId || null,
                            categoryId: draft.tickets.categoryId,
                          },
                        ],
                      },
                    });
                    setNewCatName('');
                    setNewCatDesc('');
                    setNewCatRoleId('');
                  }}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-arc-cyan/15 text-arc-cyan border border-arc-cyan/35 text-xs font-semibold hover:bg-arc-cyan hover:text-slate-950 disabled:opacity-40 transition"
                >
                  <Plus className="w-3.5 h-3.5" />{' '}
                  {!isPremium && draft.tickets.categories.length >= 2
                    ? 'Free Limit Reached (2/2) — Premium Required'
                    : 'Add Ticket Category'}
                </button>
              </div>

              {/* Existing Categories */}
              <div className="space-y-2 max-h-60 overflow-y-auto">
                {draft.tickets.categories.map((cat, idx) => (
                  <div
                    key={cat.name + idx}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg bg-obsidian-950/70 border border-white/10 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 font-medium text-white">
                        <span>{cat.emoji}</span>
                        <span className="truncate">{cat.name}</span>
                      </div>
                      <div className="text-[11px] text-slate-400 truncate mt-0.5">
                        {cat.description}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setDraft({
                          ...draft,
                          tickets: {
                            ...draft.tickets,
                            categories: draft.tickets.categories.filter((_, i) => i !== idx),
                          },
                        })
                      }
                      className="p-1.5 text-slate-400 hover:text-red-400 transition"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
                {draft.tickets.categories.length === 0 && (
                  <div className="py-6 text-center text-xs text-slate-400">
                    No categories yet. Add one above to build your ticket panel.
                  </div>
                )}
              </div>
            </HudCard>

            {/* Live Ticket Panel Preview & Deploy */}
            <HudCard className="p-5 space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono uppercase text-arc-cyan">
                  Live Ticket Panel Preview
                </span>
                <button
                  type="button"
                  disabled={deployingPanel}
                  onClick={async () => {
                    if (!guildId) return;
                    setDeployingPanel(true);
                    try {
                      const res = await api.post<{
                        ok: boolean;
                        simulated?: boolean;
                        message?: string;
                      }>(`/api/guilds/${guildId}/tickets/deploy-panel`, {
                        channelId: draft.tickets.panelChannelId,
                        title: panelTitle,
                        description: panelDescription,
                        color: panelColor,
                        categories: draft.tickets.categories,
                      });
                      notify(
                        res.simulated
                          ? res.message || 'Ticket panel simulated!'
                          : 'Ticket panel deployed to Discord!',
                        'info'
                      );
                    } catch (err) {
                      notify((err as Error).message, 'error');
                    } finally {
                      setDeployingPanel(false);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-arc-blurple hover:bg-indigo-500 text-white text-xs font-semibold transition disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  {deployingPanel ? 'Deploying...' : 'Deploy Panel'}
                </button>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <input
                  value={panelTitle}
                  onChange={(e) => setPanelTitle(e.target.value)}
                  placeholder="Panel title"
                  className="col-span-2 rounded-lg bg-obsidian-950/80 border border-white/10 px-3 py-1.5 text-xs text-white"
                />
                <input
                  type="color"
                  value={panelColor}
                  onChange={(e) => setPanelColor(e.target.value)}
                  className="w-full h-8 rounded bg-transparent border border-white/10 cursor-pointer"
                />
              </div>
              <textarea
                rows={2}
                value={panelDescription}
                onChange={(e) => setPanelDescription(e.target.value)}
                className="w-full rounded-lg bg-obsidian-950/80 border border-white/10 p-2.5 text-xs text-white"
              />

              {/* Discord Render */}
              <div className="p-4 rounded-xl bg-[#313338] border border-white/10 space-y-3">
                <div
                  className="rounded-lg bg-[#2B2D31] p-3.5 border-l-4 space-y-1.5"
                  style={{ borderLeftColor: panelColor }}
                >
                  <div className="font-semibold text-sm text-white">{panelTitle}</div>
                  <p className="text-xs text-slate-200">{panelDescription}</p>
                  <div className="text-[10px] text-slate-400 pt-1">
                    F.R.I.D.A.Y Ticket System
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  {(draft.tickets.categories.length > 0
                    ? draft.tickets.categories
                    : [{ name: 'General Support', emoji: '🎫' }]
                  ).map((cat, idx) => (
                    <span
                      key={cat.name + idx}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium text-white ${
                        idx === 0 ? 'bg-[#5865F2]' : 'bg-[#4E5058]'
                      }`}
                    >
                      <span>{cat.emoji}</span>
                      <span>{cat.name}</span>
                    </span>
                  ))}
                </div>
              </div>
            </HudCard>
          </div>

          <HudCard className="p-5">
            <h3 className="font-display font-semibold text-sm text-white mb-4">
              Active &amp; Recent Tickets
            </h3>
            <div className="space-y-2.5">
              {tickets.map((t) => (
                <div
                  key={t._id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-lg bg-obsidian-950/70 border border-white/10 text-xs"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-arc-cyan font-semibold">
                        #{t.ticketNumber}
                      </span>
                      <span className="text-white font-medium">{t.categoryName}</span>
                      <StatusBadge
                        label={t.priority}
                        tone={t.priority === 'high' || t.priority === 'urgent' ? 'crimson' : 'slate'}
                      />
                      <StatusBadge
                        label={t.status}
                        tone={t.status === 'open' ? 'emerald' : 'slate'}
                      />
                    </div>
                    <div className="text-slate-400">{t.topic}</div>
                  </div>
                  <button
                    onClick={() =>
                      updateTicketStatus(t._id, t.status === 'open' ? 'closed' : 'open')
                    }
                    className="px-3 py-1.5 rounded-lg border border-white/15 text-slate-200 hover:bg-white/5 transition self-start sm:self-center"
                  >
                    {t.status === 'open' ? 'Close Ticket' : 'Re-open'}
                  </button>
                </div>
              ))}
            </div>
          </HudCard>
        </div>
      )}

      {/* Verification */}
      {tab === 'verification' && (
        <HudCard reticle className="p-5 space-y-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-emerald-400" />
              <div>
                <h2 className="font-display font-semibold text-base text-white">
                  Verification Suite
                </h2>
                <p className="text-xs text-slate-400">
                  {draft.verification.stats.totalVerified} verified •{' '}
                  {draft.verification.stats.totalFailed} failed •{' '}
                  {draft.verification.stats.totalBlocked} blocked
                </p>
              </div>
            </div>
            <HudToggle
              checked={draft.verification.enabled}
              onChange={(v) =>
                setDraft({
                  ...draft,
                  verification: { ...draft.verification, enabled: v },
                })
              }
            />
          </div>

          <div className="grid sm:grid-cols-3 gap-4">
            <div>
              <div className="flex items-center justify-between">
                <label className="text-xs font-mono text-slate-400">Verification Mode</label>
                {!isPremium && <PremiumBadge label="ADV = PRO" />}
              </div>
              <select
                value={draft.verification.type}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    verification: {
                      ...draft.verification,
                      type: e.target.value as GuildSettings['verification']['type'],
                    },
                  })
                }
                className="w-full mt-1 rounded-lg bg-obsidian-950/80 border border-white/10 px-3 py-2 text-xs text-white"
              >
                <option value="button">One-Click Button (Free)</option>
                <option value="captcha">Image Captcha (Free)</option>
                <option value="adaptive" disabled={!isPremium}>
                  Adaptive Risk Engine {!isPremium ? '🔒 Premium' : ''}
                </option>
                <option value="webcheck" disabled={!isPremium}>
                  WebCheck (VPN / Alt Shield) {!isPremium ? '🔒 Premium' : ''}
                </option>
                <option value="passcode" disabled={!isPremium}>
                  Passcode Gate {!isPremium ? '🔒 Premium' : ''}
                </option>
                <option value="allowlist" disabled={!isPremium}>
                  Allowlist Only {!isPremium ? '🔒 Premium' : ''}
                </option>
              </select>
            </div>
            <div>
              <label className="text-xs font-mono text-slate-400">Verified Role</label>
              <select
                value={draft.verification.verifiedRoleId || ''}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    verification: {
                      ...draft.verification,
                      verifiedRoleId: e.target.value || null,
                    },
                  })
                }
                className="w-full mt-1 rounded-lg bg-obsidian-950/80 border border-white/10 px-3 py-2 text-xs text-white"
              >
                <option value="">Select role...</option>
                {roles.map((r) => (
                  <option key={r.id} value={r.id}>
                    @{r.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-mono text-slate-400">Adaptive Strictness</label>
              <select
                value={draft.verification.adaptive.strictness}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    verification: {
                      ...draft.verification,
                      adaptive: {
                        strictness: e.target.value as 'low' | 'medium' | 'high',
                      },
                    },
                  })
                }
                className="w-full mt-1 rounded-lg bg-obsidian-950/80 border border-white/10 px-3 py-2 text-xs text-white"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
            </div>
          </div>
        </HudCard>
      )}

      {/* Engagement */}
      {tab === 'engagement' && (
        <div className="grid md:grid-cols-2 gap-5">
          <HudCard className="p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-400" />
                <h3 className="font-display font-semibold text-sm text-white">Starboard</h3>
              </div>
              <HudToggle
                checked={draft.starboard.enabled}
                onChange={(v) =>
                  setDraft({ ...draft, starboard: { ...draft.starboard, enabled: v } })
                }
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-slate-400">Showcase Channel</label>
                <select
                  value={draft.starboard.channelId || ''}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      starboard: { ...draft.starboard, channelId: e.target.value || null },
                    })
                  }
                  className="w-full mt-1 rounded-lg bg-obsidian-950/80 border border-white/10 px-3 py-2 text-xs text-white"
                >
                  <option value="">Select channel...</option>
                  {channels.map((ch) => (
                    <option key={ch.id} value={ch.id}>
                      #{ch.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs text-slate-400">Star Threshold</label>
                <input
                  type="number"
                  min={1}
                  value={draft.starboard.threshold}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      starboard: { ...draft.starboard, threshold: Number(e.target.value) },
                    })
                  }
                  className="w-full mt-1 rounded-lg bg-obsidian-950/80 border border-white/10 px-3 py-2 text-xs text-white"
                />
              </div>
            </div>
          </HudCard>

          <HudCard className="p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-arc-cyan" />
                <h3 className="font-display font-semibold text-sm text-white">
                  Join-to-Create Voice (16-Btn Panel)
                </h3>
              </div>
              <HudToggle
                checked={draft.joinToCreate.enabled}
                onChange={(v) =>
                  setDraft({
                    ...draft,
                    joinToCreate: { ...draft.joinToCreate, enabled: v },
                  })
                }
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-slate-400">Default VC Name</label>
                <input
                  value={draft.joinToCreate.defaultName}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      joinToCreate: { ...draft.joinToCreate, defaultName: e.target.value },
                    })
                  }
                  className="w-full mt-1 rounded-lg bg-obsidian-950/80 border border-white/10 px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="text-xs text-slate-400">Default User Limit (0 = ∞)</label>
                <input
                  type="number"
                  min={0}
                  max={99}
                  value={draft.joinToCreate.userLimit}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      joinToCreate: {
                        ...draft.joinToCreate,
                        userLimit: Number(e.target.value),
                      },
                    })
                  }
                  className="w-full mt-1 rounded-lg bg-obsidian-950/80 border border-white/10 px-3 py-2 text-xs text-white"
                />
              </div>
            </div>
          </HudCard>

          <HudCard className="p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-semibold text-sm text-white">
                Auto-Role on Join
              </h3>
              <HudToggle
                checked={draft.autoRole.enabled}
                onChange={(v) =>
                  setDraft({ ...draft, autoRole: { ...draft.autoRole, enabled: v } })
                }
              />
            </div>
            <div>
              <label className="text-xs text-slate-400">Primary Human Auto-Role</label>
              <select
                value={draft.autoRole.humanRoleIds[0] || ''}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    autoRole: {
                      ...draft.autoRole,
                      humanRoleIds: e.target.value ? [e.target.value] : [],
                    },
                  })
                }
                className="w-full mt-1 rounded-lg bg-obsidian-950/80 border border-white/10 px-3 py-2 text-xs text-white"
              >
                <option value="">None</option>
                {roles.map((r) => (
                  <option key={r.id} value={r.id}>
                    @{r.name}
                  </option>
                ))}
              </select>
            </div>
          </HudCard>

          <HudCard className="p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-semibold text-sm text-white">
                Audit Logs &amp; Snipe Guard
              </h3>
              <HudToggle
                checked={draft.auditLogs.enabled}
                onChange={(v) =>
                  setDraft({ ...draft, auditLogs: { ...draft.auditLogs, enabled: v } })
                }
              />
            </div>
            <div>
              <label className="text-xs text-slate-400">Audit Log Channel</label>
              <select
                value={draft.auditLogs.channelId || ''}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    auditLogs: { ...draft.auditLogs, channelId: e.target.value || null },
                  })
                }
                className="w-full mt-1 rounded-lg bg-obsidian-950/80 border border-white/10 px-3 py-2 text-xs text-white"
              >
                <option value="">Select channel...</option>
                {channels.map((ch) => (
                  <option key={ch.id} value={ch.id}>
                    #{ch.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <HudToggle
                label="Log Deletes"
                checked={draft.auditLogs.logDeletes}
                onChange={(v) =>
                  setDraft({ ...draft, auditLogs: { ...draft.auditLogs, logDeletes: v } })
                }
              />
              <HudToggle
                label="Log Edits"
                checked={draft.auditLogs.logEdits}
                onChange={(v) =>
                  setDraft({ ...draft, auditLogs: { ...draft.auditLogs, logEdits: v } })
                }
              />
            </div>
          </HudCard>
        </div>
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
