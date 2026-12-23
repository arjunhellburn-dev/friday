import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Crown, ExternalLink, Server, Users } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { HudCard, StatusBadge } from '../components/ui/HudPrimitives';

export const GuildSelectPage: React.FC = () => {
  const { guilds, inviteClientId } = useAuth();
  const navigate = useNavigate();

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="text-xs font-mono uppercase tracking-widest text-arc-cyan">
            Server Matrix
          </div>
          <h1 className="text-2xl sm:text-3xl font-display font-bold text-white mt-1">
            Select a Discord Server
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Showing servers where you hold <span className="text-slate-200">Manage Server</span>{' '}
            or <span className="text-slate-200">Administrator</span> clearance.
          </p>
        </div>
        <StatusBadge label={`${guilds.length} SERVERS DETECTED`} tone="cyan" />
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
        {guilds.map((guild) => {
          const iconUrl = guild.icon
            ? `https://cdn.discordapp.com/icons/${guild.id}/${guild.icon}.png?size=128`
            : null;
          const inviteUrl = `https://discord.com/oauth2/authorize?client_id=${inviteClientId}&permissions=8&scope=bot%20applications.commands&guild_id=${guild.id}`;

          return (
            <HudCard
              key={guild.id}
              reticle={guild.botPresent}
              className="p-5 flex flex-col justify-between gap-5 hover:border-arc-cyan/50 transition"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3.5 min-w-0">
                  {iconUrl ? (
                    <img
                      src={iconUrl}
                      alt={guild.name}
                      className="w-12 h-12 rounded-xl object-cover border border-white/15"
                    />
                  ) : (
                    <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-arc-blurple/30 to-arc-cyan/20 border border-white/15 flex items-center justify-center font-display font-bold text-lg text-white">
                      {guild.name.slice(0, 2).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0">
                    <h2 className="font-display font-semibold text-base text-white truncate">
                      {guild.name}
                    </h2>
                    <div className="flex items-center gap-2 mt-1 text-xs text-slate-400">
                      <Users className="w-3.5 h-3.5" />
                      <span>{guild.memberCount?.toLocaleString() ?? '—'} members</span>
                    </div>
                  </div>
                </div>

                {guild.premiumTier !== 'free' && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-500/30 text-amber-300 text-[10px] font-mono uppercase">
                    <Crown className="w-3 h-3" />
                    {guild.premiumTier}
                  </span>
                )}
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-white/10">
                <StatusBadge
                  label={guild.botPresent ? 'F.R.I.D.A.Y ACTIVE' : 'NOT INSTALLED'}
                  tone={guild.botPresent ? 'emerald' : 'slate'}
                />

                {guild.botPresent ? (
                  <button
                    onClick={() => navigate(`/guilds/${guild.id}/overview`)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-arc-cyan/15 hover:bg-arc-cyan text-arc-cyan hover:text-slate-950 border border-arc-cyan/40 text-xs font-semibold transition"
                  >
                    Configure
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                ) : (
                  <a
                    href={inviteUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-arc-blurple/20 hover:bg-arc-blurple text-indigo-300 hover:text-white border border-arc-blurple/40 text-xs font-semibold transition"
                  >
                    Invite Bot
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
            </HudCard>
          );
        })}

        {guilds.length === 0 && (
          <HudCard className="col-span-full p-10 text-center">
            <Server className="w-8 h-8 text-slate-500 mx-auto mb-3" />
            <div className="text-sm font-medium text-slate-200">
              No manageable servers found
            </div>
            <div className="text-xs text-slate-400 mt-1">
              Ensure your Discord account has Administrator or Manage Server permissions.
            </div>
          </HudCard>
        )}
      </div>
    </div>
  );
};
