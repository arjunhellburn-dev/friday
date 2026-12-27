import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Activity,
  Coins,
  Search,
  Server,
  ShieldAlert,
  Sparkles,
  Terminal,
  Users,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export const CommandPalette: React.FC<{
  open: boolean;
  onClose: () => void;
}> = ({ open, onClose }) => {
  const [query, setQuery] = useState('');
  const navigate = useNavigate();
  const { guildId } = useParams();
  const { guilds, user } = useAuth();

  const activeGuildId = guildId || guilds.find((g) => g.botPresent)?.id || guilds[0]?.id;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (open) onClose();
      }
      if (e.key === 'Escape' && open) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const items = useMemo(() => {
    const list: Array<{ label: string; group: string; path: string; icon: React.ReactNode }> = [
      { label: 'Server Matrix (All Guilds)', group: 'Navigation', path: '/guilds', icon: <Server className="w-4 h-4" /> },
    ];
    if (activeGuildId) {
      list.push(
        { label: 'Command Center Overview', group: 'Modules', path: `/guilds/${activeGuildId}/overview`, icon: <Activity className="w-4 h-4" /> },
        { label: 'Moderation & Cases', group: 'Modules', path: `/guilds/${activeGuildId}/moderation`, icon: <ShieldAlert className="w-4 h-4" /> },
        { label: 'Protection Matrix (Anti-Nuke / Anti-Spam)', group: 'Modules', path: `/guilds/${activeGuildId}/protection`, icon: <ShieldAlert className="w-4 h-4 text-arc-cyan" /> },
        { label: 'Community Hub (Welcome / Tickets / Verify)', group: 'Modules', path: `/guilds/${activeGuildId}/community`, icon: <Users className="w-4 h-4" /> },
        { label: 'Roles & Economy', group: 'Modules', path: `/guilds/${activeGuildId}/roles-economy`, icon: <Coins className="w-4 h-4" /> },
        { label: 'Custom Branding Studio', group: 'Modules', path: `/guilds/${activeGuildId}/custom-branding`, icon: <Sparkles className="w-4 h-4 text-amber-400" /> },
        { label: 'Buy Custom Branding / Pro', group: 'Modules', path: `/guilds/${activeGuildId}/custom-branding/buy`, icon: <Sparkles className="w-4 h-4 text-amber-300" /> },
        { label: '78 Commands & Prefix', group: 'Modules', path: `/guilds/${activeGuildId}/commands`, icon: <Sparkles className="w-4 h-4" /> }
      );
    }
    if (user?.isDeveloper) {
      list.push({
        label: 'Developer Console',
        group: 'System',
        path: '/developer',
        icon: <Terminal className="w-4 h-4 text-amber-400" />,
      });
    }
    for (const g of guilds.filter((x) => x.botPresent)) {
      list.push({
        label: `Switch to ${g.name}`,
        group: 'Servers',
        path: `/guilds/${g.id}/overview`,
        icon: <Sparkles className="w-4 h-4 text-indigo-400" />,
      });
    }
    const q = query.trim().toLowerCase();
    return q ? list.filter((i) => i.label.toLowerCase().includes(q)) : list;
  }, [activeGuildId, guilds, query, user]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-24 bg-black/70 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-xl hud-panel-cyan overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 py-3 border-b border-white/10">
          <Search className="w-4 h-4 text-arc-cyan" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to module, server, or console..."
            className="w-full bg-transparent text-sm text-white placeholder-slate-400 outline-none"
          />
          <kbd className="px-1.5 py-0.5 text-[10px] font-mono rounded bg-white/10 text-slate-300">
            ESC
          </kbd>
        </div>
        <div className="max-h-80 overflow-y-auto p-2 space-y-1">
          {items.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">No matching destinations</div>
          ) : (
            items.map((item) => (
              <button
                key={item.path + item.label}
                onClick={() => {
                  navigate(item.path);
                  onClose();
                  setQuery('');
                }}
                className="w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-left text-sm text-slate-200 hover:bg-arc-cyan/10 hover:text-white transition"
              >
                <div className="flex items-center gap-3">
                  <span className="text-slate-400">{item.icon}</span>
                  <span>{item.label}</span>
                </div>
                <span className="text-[10px] font-mono uppercase text-slate-500">
                  {item.group}
                </span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
