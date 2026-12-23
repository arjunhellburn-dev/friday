# F.R.I.D.A.Y — Stark-Tech HUD Dashboard

A standalone web dashboard for the **F.R.I.D.A.Y** Discord bot (`arjunhellburn-dev/friday`), built with **Vite + React + TypeScript + Tailwind CSS** and an **Express + Mongoose** API backend.

## Features
- **Stark-Tech HUD Design**: Obsidian glassmorphism, Arc-Reactor Cyan & Discord Blurple telemetry accents, `Ctrl+K` Command Palette, and live status indicators.
- **Discord OAuth2 + Local Demo Mode**: Authorize with Discord to manage your servers, or click **Launch Demo Preview** to explore all features immediately without credentials.
- **1:1 F.R.I.D.A.Y Schema Parity**:
  - **Overview & Telemetry**: Live KPI cards, 7-day moderation/activity chart, quick system toggles, and recent infraction feed.
  - **Moderation & Cases**: Searchable/filterable cases (`BAN`, `TEMPBAN`, `KICK`, `MUTE`, `WARN`), case detail drawer, and mod settings.
  - **Protection Matrix**: Anti-Nuke thresholds & whitelist, Anti-Spam rate limits & escalating punishment ladder, Word Blacklist manager.
  - **Community Hub**: Welcome & Branding (with Live Discord Embed Preview), Tickets queue & config, Verification modes & stats, Starboard / Suggestions / Auto-Role / Join-to-Create.
  - **Roles & Economy**: Role-giving shorthand mappings (`/staff`, `/vip`, `/friend`, `/guest`, `/girl`), Role Menus, and Economy Leaderboard.
  - **Developer Console**: Global Maintenance Mode, Guild Premium grants, and Error Log telemetry.

## Quick Start

```bash
npm run install:all
npm run dev
```

Open `http://localhost:5173` in your browser.
