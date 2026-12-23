import type { Config } from 'tailwindcss';

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        obsidian: {
          950: '#07090E',
          900: '#0B0F17',
          850: '#101624',
          800: '#161E31',
        },
        arc: {
          cyan: '#00E5FF',
          blurple: '#5865F2',
          emerald: '#10B981',
          amber: '#F59E0B',
          crimson: '#EF4444',
        },
      },
      fontFamily: {
        display: ['"Space Grotesk"', 'system-ui', 'sans-serif'],
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace'],
      },
      boxShadow: {
        'hud-cyan': '0 0 24px -6px rgba(0, 229, 255, 0.35)',
        'hud-blurple': '0 0 24px -6px rgba(88, 101, 242, 0.45)',
      },
    },
  },
  plugins: [],
} satisfies Config;
