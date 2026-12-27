import type { Config } from 'tailwindcss';

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        obsidian: {
          950: '#050608',
          900: '#090B10',
          850: '#0E1219',
          800: '#151A24',
        },
        arc: {
          cyan: '#FF7A18',     // Ember Orange primary accent (matches F logo rim glow)
          blurple: '#5865F2',  // Discord Blurple for Discord OAuth/actions
          emerald: '#00FF66',  // Matrix Neon Green
          amber: '#FFB020',
          crimson: '#EF4444',
        },
      },
      fontFamily: {
        display: ['"Space Grotesk"', 'system-ui', 'sans-serif'],
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace'],
      },
      boxShadow: {
        'hud-cyan': '0 0 24px -6px rgba(255, 122, 24, 0.45)',
        'hud-blurple': '0 0 24px -6px rgba(88, 101, 242, 0.45)',
        'hud-matrix': '0 0 24px -6px rgba(0, 255, 102, 0.35)',
      },
    },
  },
  plugins: [],
} satisfies Config;
