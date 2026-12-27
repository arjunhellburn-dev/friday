import React, { useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate, useParams } from 'react-router-dom';
import {
  Activity,
  BookOpen,
  ChevronDown,
  Coins,
  Crown,
  Gavel,
  LogOut,
  Menu,
  Palette,
  Search,
  Server,
  ShieldCheck,
  Terminal,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { StatusBadge } from '../ui/HudPrimitives';
import { MatrixBackdrop } from '../ui/MatrixBackdrop';
import { CommandPalette } from './CommandPalette';

export const AppShell: React.FC = () => {
  const { user, guilds, logout, loadGuildResources } = useAuth();
  const { guildId } = useParams();
  const navigate = useNavigate();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const activeGuild = guilds.find((g) => g.id === guildId);

  useEffect(() => {
    if (guildId) loadGuildResources(guildId);
  }, [guildId, loadGuildResources]);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  const navItems = guildId
    ? [
        { to: `/guilds/${guildId}/overview`, label: 'Command Center', icon: <Activity className="w-4 h-4" /> },
        { to: `/guilds/${guildId}/moderation`, label: 'Moderation & Cases', icon: <Gavel className="w-4 h-4" /> },
        { to: `/guilds/${guildId}/protection`, label: 'Protection Matrix', icon: <ShieldCheck className="w-4 h-4" /> },
        { to: `/guilds/${guildId}/community`, label: 'Community Hub', icon: <Users className="w-4 h-4" /> },
        { to: `/guilds/${guildId}/custom-branding`, label: 'Custom Branding', icon: <Palette className="w-4 h-4" /> },
        { to: `/guilds/${guildId}/roles-economy`, label: 'Roles & Economy', icon: <Coins className="w-4 h-4" /> },
        { to: `/guilds/${guildId}/commands`, label: '78 Commands & Prefix', icon: <BookOpen className="w-4 h-4" /> },
      ]
    : [];

  const sidebarContent = (
    <div className="flex flex-col h-full p-4">
      {/* Brand */}
      <div
        onClick={() => navigate('/guilds')}
        className="flex items-center gap-3 px-2 py-2 cursor-pointer group"
      >
        <div className="relative w-10 h-10 rounded-lg overflow-hidden border border-arc-cyan/50 shadow-hud-cyan shrink-0">
          <img
            src="/friday-logo.jpg"
            alt="F.R.I.D.A.Y"
            className="w-full h-full object-cover"
          />
          <span className="absolute bottom-0.5 right-0.5 w-2 h-2 rounded-full bg-arc-emerald animate-pulse ring-2 ring-obsidian-950" />
        </div>
        <div>
          <div className="font-display font-bold tracking-wider text-sm text-white group-hover:text-arc-cyan transition">
            F.R.I.D.A.Y
          </div>
          <div className="text-[10px] font-mono uppercase tracking-widest text-slate-400">
            Club DevX
          </div>
        </div>
      </div>

      {/* Guild Switcher */}
      <div className="mt-5">
        <div className="text-[10px] font-mono uppercase tracking-widest text-slate-500 px-2 mb-1.5">
          Active Target
        </div>
        <div className="relative">
          <select
            value={guildId || ''}
            onChange={(e) => {
              if (e.target.value) navigate(`/guilds/${e.target.value}/overview`);
            }}
            className="w-full appearance-none rounded-lg bg-obsidian-900/90 border border-white/10 px-3 py-2 pr-8 text-xs font-medium text-slate-100 outline-none focus:border-arc-cyan/60 transition cursor-pointer"
          >
            <option value="" disabled>
              Select a server...
            </option>
            {guilds
              .filter((g) => g.botPresent)
              .map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
          </select>
          <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        </div>
      </div>

      {/* Navigation */}
      <nav className="mt-6 flex-1 space-y-1 overflow-y-auto">
        <NavLink
          to="/guilds"
          end
          onClick={() => setMobileOpen(false)}
          className={({ isActive }) =>
            `flex items-center gap-3 px-3 py-2 rounded-lg text-xs font-medium transition ${
              isActive
                ? 'bg-arc-cyan/15 text-arc-cyan border border-arc-cyan/30'
                : 'text-slate-400 hover:text-slate-100 hover:bg-white/5'
            }`
          }
        >
          <Server className="w-4 h-4" />
          Server Matrix
        </NavLink>

        {navItems.length > 0 && (
          <>
            <div className="pt-4 pb-1 px-2 text-[10px] font-mono uppercase tracking-widest text-slate-500">
              Guild Systems
            </div>
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3 py-2 rounded-lg text-xs font-medium transition ${
                    isActive
                      ? 'bg-arc-cyan/15 text-arc-cyan border border-arc-cyan/30 shadow-hud-cyan'
                      : 'text-slate-400 hover:text-slate-100 hover:bg-white/5'
                  }`
                }
              >
                {item.icon}
                {item.label}
              </NavLink>
            ))}
          </>
        )}

        {user?.isDeveloper && (
          <>
            <div className="pt-4 pb-1 px-2 text-[10px] font-mono uppercase tracking-widest text-slate-500">
              Owner Override
            </div>
            <NavLink
              to="/developer"
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2 rounded-lg text-xs font-medium transition ${
                  isActive
                    ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-white/5'
                }`
              }
            >
              <Terminal className="w-4 h-4" />
              Developer Console
            </NavLink>
          </>
        )}
      </nav>

      {/* Telemetry Footer */}
      <div className="pt-4 border-t border-white/10 space-y-3">
        {activeGuild && activeGuild.premiumTier === 'free' && (
          <button
            onClick={() => {
              setMobileOpen(false);
              navigate(`/guilds/${activeGuild.id}/custom-branding/buy`);
            }}
            className="w-full p-2.5 rounded-xl bg-gradient-to-r from-amber-500/20 to-orange-500/15 border border-amber-500/35 text-left hover:border-amber-400 transition group"
          >
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-300">
                <Crown className="w-3.5 h-3.5" />
                Buy Custom Branding
              </span>
              <span className="text-[10px] font-mono text-amber-200 group-hover:translate-x-0.5 transition">
                →
              </span>
            </div>
            <div className="text-[10px] text-slate-300 mt-0.5">
              Unlock custom logo, V2 &amp; Pro perks
            </div>
          </button>
        )}

        <div className="px-2 py-2 rounded-lg bg-obsidian-950/70 border border-white/5 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
            <span className="text-[11px] font-mono text-slate-300">CORE ONLINE</span>
          </div>
          <StatusBadge
            label={user?.isDemo ? 'DEMO' : 'LIVE'}
            tone={user?.isDemo ? 'cyan' : 'emerald'}
          />
        </div>

        <div className="flex items-center justify-between px-2">
          <div className="min-w-0">
            <div className="text-xs font-medium text-white truncate">
              {user?.global_name || user?.username}
            </div>
            <div className="text-[10px] font-mono text-slate-400 truncate">
              @{user?.username}
            </div>
          </div>
          <button
            onClick={logout}
            title="Disconnect Session"
            className="p-2 rounded-lg text-slate-400 hover:text-red-400 hover:bg-red-500/10 transition"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex relative">
      <MatrixBackdrop opacity={0.07} />
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 border-r border-white/10 bg-obsidian-950/85 backdrop-blur-xl relative z-10">
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/70"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative w-64 bg-obsidian-950 border-r border-white/10 h-full z-50">
            <button
              onClick={() => setMobileOpen(false)}
              className="absolute top-4 right-4 p-1.5 text-slate-400 hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
            {sidebarContent}
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 h-14 border-b border-white/10 bg-obsidian-950/75 backdrop-blur-xl px-4 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-300 hover:bg-white/5"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-xs font-mono text-slate-400">
              <span>HUD</span>
              <span>/</span>
              <span className="text-slate-100 font-medium">
                {activeGuild ? activeGuild.name : 'Global'}
              </span>
              {activeGuild && activeGuild.premiumTier !== 'free' && (
                <StatusBadge label={activeGuild.premiumTier} tone="blurple" />
              )}
            </div>
          </div>

          <button
            onClick={() => setPaletteOpen(true)}
            className="flex items-center gap-2.5 px-3 py-1.5 rounded-lg bg-obsidian-900/90 border border-white/10 text-xs text-slate-400 hover:text-white hover:border-arc-cyan/40 transition"
          >
            <Search className="w-3.5 h-3.5 text-arc-cyan" />
            <span className="hidden sm:inline">Quick Jump</span>
            <kbd className="px-1.5 py-0.5 text-[10px] font-mono rounded bg-white/5 text-slate-300">
              Ctrl K
            </kbd>
          </button>
        </header>

        <main className="flex-1 p-4 lg:p-8 max-w-7xl w-full mx-auto">
          <Outlet />
        </main>
      </div>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
    </div>
  );
};
