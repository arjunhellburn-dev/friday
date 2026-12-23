import React from 'react';
import { Crown, Lock } from 'lucide-react';
import { StatusBadge } from './HudPrimitives';

export const PremiumBadge: React.FC<{ label?: string }> = ({ label = 'PREMIUM' }) => (
  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-500/35 text-amber-300 text-[10px] font-mono uppercase tracking-wider">
    <Crown className="w-3 h-3" />
    {label}
  </span>
);

export const PremiumGate: React.FC<{
  unlocked: boolean;
  featureName: string;
  description?: string;
  children: React.ReactNode;
}> = ({ unlocked, featureName, description, children }) => {
  if (unlocked) return <>{children}</>;

  return (
    <div className="relative rounded-xl overflow-hidden">
      <div className="pointer-events-none select-none opacity-35 blur-[1px]">
        {children}
      </div>
      <div className="absolute inset-0 z-10 flex flex-col items-center justify-center p-5 text-center bg-obsidian-950/75 backdrop-blur-sm border border-amber-500/30 rounded-xl">
        <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/40 flex items-center justify-center text-amber-300 mb-2.5">
          <Lock className="w-5 h-5" />
        </div>
        <div className="flex items-center gap-2 mb-1">
          <span className="font-display font-semibold text-sm text-white">
            {featureName}
          </span>
          <StatusBadge label="PREMIUM ONLY" tone="amber" />
        </div>
        <p className="text-xs text-slate-300 max-w-sm">
          {description ||
            'This server is on the Free tier. Upgrade to Basic, Pro, or Lifetime Premium to unlock this feature.'}
        </p>
      </div>
    </div>
  );
};
