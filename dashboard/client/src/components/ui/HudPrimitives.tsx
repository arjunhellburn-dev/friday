import React from 'react';
import { Loader2, Save } from 'lucide-react';

export const HudCard: React.FC<{
  children: React.ReactNode;
  className?: string;
  reticle?: boolean;
  cyan?: boolean;
}> = ({ children, className = '', reticle = false, cyan = false }) => (
  <div
    className={`rounded-xl ${cyan ? 'hud-panel-cyan' : 'hud-panel'} ${
      reticle ? 'hud-reticle' : ''
    } ${className}`}
  >
    {children}
  </div>
);

export const StatusBadge: React.FC<{
  label: string;
  tone?: 'cyan' | 'blurple' | 'emerald' | 'amber' | 'crimson' | 'slate';
}> = ({ label, tone = 'slate' }) => {
  const styles: Record<string, string> = {
    cyan: 'bg-arc-cyan/15 text-arc-cyan border-arc-cyan/30',
    blurple: 'bg-arc-blurple/20 text-indigo-300 border-arc-blurple/40',
    emerald: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    amber: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    crimson: 'bg-red-500/15 text-red-300 border-red-500/30',
    slate: 'bg-slate-700/30 text-slate-300 border-slate-600/40',
  };
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-mono uppercase tracking-wider border ${styles[tone]}`}
    >
      {label}
    </span>
  );
};

export const HudToggle: React.FC<{
  checked: boolean;
  onChange: (val: boolean) => void;
  label?: string;
  description?: string;
}> = ({ checked, onChange, label, description }) => (
  <label className="flex items-center justify-between gap-4 cursor-pointer select-none">
    {(label || description) && (
      <div>
        {label && <div className="text-sm font-medium text-slate-100">{label}</div>}
        {description && <div className="text-xs text-slate-400 mt-0.5">{description}</div>}
      </div>
    )}
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 rounded-full border transition-colors duration-200 ${
        checked
          ? 'bg-arc-cyan/25 border-arc-cyan shadow-hud-cyan'
          : 'bg-slate-800/80 border-slate-600/60'
      }`}
    >
      <span
        className={`pointer-events-none inline-block h-4 w-4 rounded-full transform transition-transform duration-200 mt-[3px] ${
          checked ? 'translate-x-5 bg-arc-cyan' : 'translate-x-1 bg-slate-400'
        }`}
      />
    </button>
  </label>
);

export const KpiTile: React.FC<{
  title: string;
  value: string | number;
  sublabel?: string;
  icon: React.ReactNode;
  accent?: 'cyan' | 'blurple' | 'emerald' | 'amber';
}> = ({ title, value, sublabel, icon, accent = 'cyan' }) => {
  const accentRing: Record<string, string> = {
    cyan: 'text-arc-cyan bg-arc-cyan/10 border-arc-cyan/30',
    blurple: 'text-indigo-400 bg-arc-blurple/15 border-arc-blurple/35',
    emerald: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/30',
    amber: 'text-amber-400 bg-amber-500/10 border-amber-500/30',
  };

  return (
    <HudCard reticle className="p-4 flex items-start justify-between gap-3">
      <div>
        <div className="text-xs font-mono uppercase tracking-wider text-slate-400">
          {title}
        </div>
        <div className="text-2xl font-display font-bold text-white mt-1.5 tracking-tight">
          {value}
        </div>
        {sublabel && <div className="text-xs text-slate-400 mt-1">{sublabel}</div>}
      </div>
      <div className={`p-2.5 rounded-lg border ${accentRing[accent]}`}>{icon}</div>
    </HudCard>
  );
};

export const SaveBar: React.FC<{
  dirty: boolean;
  saving: boolean;
  onSave: () => void;
  onReset?: () => void;
}> = ({ dirty, saving, onSave, onReset }) => {
  if (!dirty) return null;
  return (
    <div className="sticky bottom-4 z-30 mt-6 flex items-center justify-between gap-4 px-5 py-3 rounded-xl hud-panel-cyan">
      <div className="flex items-center gap-2.5 text-sm">
        <span className="h-2 w-2 rounded-full bg-arc-cyan animate-pulse" />
        <span className="text-slate-100 font-medium">Unsaved configuration changes</span>
      </div>
      <div className="flex items-center gap-2.5">
        {onReset && (
          <button
            type="button"
            onClick={onReset}
            className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-300 hover:text-white hover:bg-white/5 transition"
          >
            Discard
          </button>
        )}
        <button
          type="button"
          disabled={saving}
          onClick={onSave}
          className="inline-flex items-center gap-2 px-4 py-1.5 rounded-lg text-xs font-semibold bg-arc-cyan text-slate-950 hover:bg-cyan-300 disabled:opacity-50 transition shadow-hud-cyan"
        >
          {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
          {saving ? 'Syncing...' : 'Save Changes'}
        </button>
      </div>
    </div>
  );
};
