import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from '../lib/api';
import { DiscordChannel, DiscordRole, GuildSummary, UserSession } from '../types/friday';

interface Toast {
  id: number;
  message: string;
  type: 'success' | 'error' | 'info';
}

interface AuthContextValue {
  user: UserSession | null;
  loading: boolean;
  guilds: GuildSummary[];
  inviteClientId: string;
  resourcesByGuild: Record<string, { channels: DiscordChannel[]; roles: DiscordRole[] }>;
  refreshAuth: () => Promise<void>;
  refreshGuilds: () => Promise<void>;
  loadGuildResources: (guildId: string) => Promise<void>;
  loginDemo: () => Promise<void>;
  logout: () => Promise<void>;
  notify: (message: string, type?: Toast['type']) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [guilds, setGuilds] = useState<GuildSummary[]>([]);
  const [inviteClientId, setInviteClientId] = useState('');
  const [resourcesByGuild, setResourcesByGuild] = useState<
    Record<string, { channels: DiscordChannel[]; roles: DiscordRole[] }>
  >({});
  const [toasts, setToasts] = useState<Toast[]>([]);

  const notify = useCallback((message: string, type: Toast['type'] = 'success') => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3400);
  }, []);

  const refreshGuilds = useCallback(async () => {
    try {
      const data = await api.get<{ guilds: GuildSummary[]; inviteClientId: string }>('/api/guilds');
      setGuilds(data.guilds);
      setInviteClientId(data.inviteClientId);
    } catch {
      setGuilds([]);
    }
  }, []);

  const refreshAuth = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.get<{ user: UserSession }>('/api/auth/me');
      setUser(data.user);
      await refreshGuilds();
    } catch {
      try {
        const demo = await api.post<{ user: UserSession }>('/api/auth/demo');
        setUser(demo.user);
        await refreshGuilds();
      } catch {
        setUser(null);
        setGuilds([]);
      }
    } finally {
      setLoading(false);
    }
  }, [refreshGuilds]);

  useEffect(() => {
    refreshAuth();
  }, [refreshAuth]);

  const loadGuildResources = useCallback(
    async (guildId: string) => {
      if (resourcesByGuild[guildId]) return;
      try {
        const data = await api.get<{ channels: DiscordChannel[]; roles: DiscordRole[] }>(
          `/api/guilds/${guildId}/resources`
        );
        setResourcesByGuild((prev) => ({ ...prev, [guildId]: data }));
      } catch {
        // Ignore if unavailable
      }
    },
    [resourcesByGuild]
  );

  const loginDemo = useCallback(async () => {
    const data = await api.post<{ user: UserSession }>('/api/auth/demo');
    setUser(data.user);
    await refreshGuilds();
    notify('Demo Telemetry Session Initialized', 'info');
  }, [refreshGuilds, notify]);

  const logout = useCallback(async () => {
    await api.post('/api/auth/logout');
    setUser(null);
    setGuilds([]);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        guilds,
        inviteClientId,
        resourcesByGuild,
        refreshAuth,
        refreshGuilds,
        loadGuildResources,
        loginDemo,
        logout,
        notify,
      }}
    >
      {children}
      {/* Floating HUD Toasts */}
      <div className="fixed bottom-5 right-5 z-50 flex flex-col gap-2 pointer-events-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto px-4 py-2.5 rounded-lg text-sm font-medium backdrop-blur-xl border shadow-xl transition-all ${
              t.type === 'error'
                ? 'bg-red-950/85 border-red-500/40 text-red-200'
                : t.type === 'info'
                ? 'bg-cyan-950/85 border-arc-cyan/40 text-cyan-100'
                : 'bg-emerald-950/85 border-emerald-500/40 text-emerald-100'
            }`}
          >
            {t.message}
          </div>
        ))}
      </div>
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
