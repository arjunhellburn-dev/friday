import React, { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { BookOpen, Search, Terminal } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { GuildSettings } from '../types/friday';
import { HudCard, SaveBar, StatusBadge } from '../components/ui/HudPrimitives';
import { PremiumBadge, PremiumGate } from '../components/ui/PremiumGate';

interface CommandDef {
  name: string;
  category: 'Community' | 'Moderation' | 'Utility' | 'Economy' | 'Protection' | 'Roles' | 'Developer';
  desc: string;
  premium?: boolean;
}

const COMMANDS: CommandDef[] = [
  // Moderation
  { name: '/ban', category: 'Moderation', desc: 'Ban a member with optional tempban duration & case ID' },
  { name: '/unban', category: 'Moderation', desc: 'Revoke an active ban by user ID' },
  { name: '/kick', category: 'Moderation', desc: 'Kick a member with role-hierarchy validation' },
  { name: '/mute', category: 'Moderation', desc: 'Timeout a member with preset or custom reason' },
  { name: '/unmute', category: 'Moderation', desc: 'Remove timeout from a member' },
  { name: '/warn', category: 'Moderation', desc: 'Issue a tracked warning case' },
  { name: '/warnings', category: 'Moderation', desc: 'View a member’s infraction history' },
  { name: '/case', category: 'Moderation', desc: 'Inspect or update a specific moderation case' },
  { name: '/clear', category: 'Moderation', desc: 'Bulk purge messages with optional user filter' },
  { name: '/slowmode', category: 'Moderation', desc: 'Configure channel slowmode interval' },
  { name: '/lock', category: 'Moderation', desc: 'Lock the current channel for @everyone' },
  { name: '/unlock', category: 'Moderation', desc: 'Unlock a previously locked channel' },
  { name: '/lockdown', category: 'Moderation', desc: 'Server-wide emergency channel lockdown' },
  { name: '/antinuke', category: 'Moderation', desc: 'Configure structural anti-nuke thresholds' },
  { name: '/antispam', category: 'Moderation', desc: 'Configure flood & escalating spam ladder' },
  { name: '/blacklist', category: 'Moderation', desc: 'Manage word & regex blacklist rules' },
  { name: '/staff', category: 'Moderation', desc: 'Assign/remove configured Staff role' },
  { name: '/vip', category: 'Moderation', desc: 'Assign/remove configured VIP role' },
  { name: '/friend', category: 'Moderation', desc: 'Assign/remove configured Friend role' },
  { name: '/guest', category: 'Moderation', desc: 'Assign/remove configured Guest role' },
  { name: '/girl', category: 'Moderation', desc: 'Assign/remove configured Girl role' },
  // Protection & Roles
  { name: '/antilink', category: 'Protection', desc: 'Toggle automated Discord invite & link filtering' },
  { name: '/roleconfig', category: 'Roles', desc: 'Map shorthand role commands to Discord roles' },
  // Community
  { name: '/ticket', category: 'Community', desc: 'Deploy ticket panels & manage HTML transcripts', premium: true },
  { name: '/verification', category: 'Community', desc: 'Button, Captcha, Adaptive & WebCheck verification', premium: true },
  { name: '/welcome', category: 'Community', desc: 'Custom welcome embeds & V2 containers' },
  { name: '/branding', category: 'Community', desc: 'Per-guild logo, banner, color & footer', premium: true },
  { name: '/prefix', category: 'Community', desc: 'Set custom text command prefix', premium: true },
  { name: '/jointocreate', category: 'Community', desc: '16-button temporary voice channel interface' },
  { name: '/autorole', category: 'Community', desc: 'Auto-assign roles to new humans & bots' },
  { name: '/starboard', category: 'Community', desc: 'Highlight starred messages in a showcase channel' },
  { name: '/suggest', category: 'Community', desc: 'Community suggestions with upvote/downvote' },
  { name: '/giveaway', category: 'Community', desc: 'Host timed giveaways with automatic winner rolls' },
  { name: '/poll', category: 'Community', desc: 'Interactive multi-option community polls' },
  { name: '/birthday', category: 'Community', desc: 'Track & celebrate member birthdays' },
  { name: '/buttonrole', category: 'Community', desc: 'Self-assignable button role menus' },
  { name: '/dropdownrole', category: 'Community', desc: 'Self-assignable dropdown role menus' },
  { name: '/reactionrole', category: 'Community', desc: 'Classic reaction-based role assignment' },
  { name: '/rolepanel', category: 'Community', desc: 'Multi-role panel builder' },
  { name: '/staffsetup', category: 'Community', desc: 'Configure staff tiers & promotion logs', premium: true },
  { name: '/staffmanage', category: 'Community', desc: 'Manage staff LOA, notes & strikes', premium: true },
  { name: '/backup', category: 'Community', desc: 'Create & restore server structure backups', premium: true },
  { name: '/autopurge', category: 'Community', desc: 'Scheduled channel message auto-cleanup', premium: true },
  { name: '/sticky', category: 'Community', desc: 'Pin persistent sticky messages to channels', premium: true },
  { name: '/logs', category: 'Community', desc: 'Configure message delete & edit audit logs' },
  // Economy
  { name: '/profile', category: 'Economy', desc: 'View wallet, bank, streak & game stats' },
  { name: '/cash', category: 'Economy', desc: 'Check current coin balance' },
  { name: '/daily', category: 'Economy', desc: 'Claim daily coin reward with streak multiplier', premium: true },
  { name: '/transfer', category: 'Economy', desc: 'Send coins to another server member' },
  { name: '/coinflip', category: 'Economy', desc: 'Wager coins on heads or tails' },
  { name: '/slot', category: 'Economy', desc: 'Spin the F.R.I.D.A.Y slot machine' },
  // Utility
  { name: '/help', category: 'Utility', desc: 'Interactive Components V2 command browser' },
  { name: '/snipe', category: 'Utility', desc: 'Recover the most recently deleted message' },
  { name: '/afk', category: 'Utility', desc: 'Set an AFK status with auto-reply' },
  { name: '/reminder', category: 'Utility', desc: 'Schedule personal DM or channel reminders' },
  { name: '/server', category: 'Utility', desc: 'Display server telemetry & role counts' },
  { name: '/chatcount', category: 'Utility', desc: 'View top active chatters leaderboard' },
  // Developer
  { name: '/maintenance', category: 'Developer', desc: 'Toggle global bot maintenance mode' },
  { name: '/grantpremium', category: 'Developer', desc: 'Grant Basic, Pro, or Lifetime guild premium' },
  { name: '/errorlogs', category: 'Developer', desc: 'Inspect recent runtime error telemetry' },
];

const CATEGORIES = ['ALL', 'Moderation', 'Community', 'Protection', 'Roles', 'Economy', 'Utility', 'Developer'] as const;

export const CommandsPage: React.FC = () => {
  const { guildId } = useParams();
  const { notify } = useAuth();
  const [cat, setCat] = useState<(typeof CATEGORIES)[number]>('ALL');
  const [search, setSearch] = useState('');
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

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return COMMANDS.filter((c) => {
      if (cat !== 'ALL' && c.category !== cat) return false;
      if (!q) return true;
      return c.name.toLowerCase().includes(q) || c.desc.toLowerCase().includes(q);
    });
  }, [cat, search]);

  const isPremium = premiumTier !== 'free';
  const dirty = Boolean(original && draft) && original!.prefix !== draft!.prefix;

  const savePrefix = async () => {
    if (!guildId || !draft) return;
    setSaving(true);
    try {
      const res = await api.patch<{ settings: GuildSettings }>(
        `/api/guilds/${guildId}/settings`,
        { prefix: draft.prefix }
      );
      setOriginal(res.settings);
      setDraft(structuredClone(res.settings));
      notify(`Custom prefix updated to "${res.settings.prefix}"`);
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
          Bot Capabilities
        </div>
        <h1 className="text-2xl font-display font-bold text-white mt-0.5">
          F.R.I.D.A.Y Command Matrix &amp; Prefix
        </h1>
      </div>

      {/* Custom Prefix (Premium Gated) */}
      {draft && (
        <PremiumGate
          unlocked={isPremium}
          featureName="Custom Command Prefix"
          description="Free servers use the default '!' prefix. Upgrade to Premium to set a custom prefix."
        >
          <HudCard reticle className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <Terminal className="w-5 h-5 text-arc-cyan" />
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-display font-semibold text-sm text-white">
                    Custom Text Prefix
                  </span>
                  <PremiumBadge />
                </div>
                <div className="text-xs text-slate-400">
                  Prefix used for legacy text commands and aliases in this server.
                </div>
              </div>
            </div>
            <input
              maxLength={5}
              value={draft.prefix}
              onChange={(e) => setDraft({ ...draft, prefix: e.target.value })}
              className="w-28 text-center font-mono text-sm rounded-lg bg-obsidian-950/80 border border-arc-cyan/40 px-3 py-2 text-arc-cyan outline-none"
            />
          </HudCard>
        </PremiumGate>
      )}

      {/* Command Explorer */}
      <HudCard className="p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {CATEGORIES.map((c) => (
              <button
                key={c}
                onClick={() => setCat(c)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-mono transition border ${
                  cat === c
                    ? 'bg-arc-cyan/20 text-arc-cyan border-arc-cyan/40'
                    : 'bg-obsidian-950/60 text-slate-400 border-white/10 hover:text-white'
                }`}
              >
                {c}
              </button>
            ))}
          </div>

          <div className="relative w-full md:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search slash commands..."
              className="w-full rounded-lg bg-obsidian-950/80 border border-white/10 pl-8 pr-3 py-1.5 text-xs text-white placeholder-slate-500 outline-none focus:border-arc-cyan/50"
            />
          </div>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {filtered.map((cmd) => (
            <div
              key={cmd.name}
              className="p-3.5 rounded-xl bg-obsidian-950/70 border border-white/10 hover:border-arc-cyan/35 transition space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs font-semibold text-arc-cyan">
                  {cmd.name}
                </span>
                <div className="flex items-center gap-1.5">
                  {cmd.premium && <PremiumBadge label="PRO" />}
                  <StatusBadge label={cmd.category} tone="slate" />
                </div>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">{cmd.desc}</p>
            </div>
          ))}
        </div>

        {filtered.length === 0 && (
          <div className="py-8 text-center text-xs text-slate-400 flex flex-col items-center gap-2">
            <BookOpen className="w-6 h-6 text-slate-500" />
            No commands match your filter.
          </div>
        )}
      </HudCard>

      <SaveBar
        dirty={dirty}
        saving={saving}
        onSave={savePrefix}
        onReset={() => original && setDraft(structuredClone(original))}
      />
    </div>
  );
};
