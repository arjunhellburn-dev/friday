# F.R.I.D.A.Y — Fully Responsive Intelligent Discord Assistant for You

> *"Fast, precise, and always in control of the server environment."*

F.R.I.D.A.Y is a production-ready, multi-guild Discord moderation, community management, security, and economy bot built on **discord.js v14**, **Components V2**, and **MongoDB** (with automatic embedded MongoDB fallback for zero-config local runs).

---

## ✨ Features at a Glance

| Feature | Details |
|---|---|
| **85 Slash Commands** | Organized across 7 categories: Community (34), Moderation (21), Utility (11), Developer (9), Economy (7), Protection (1), Roles (2) |
| **Components V2 UI** | Transparent-style V2 containers, action buttons, select menus, modals, and autocomplete |
| **Centralized Config** | `src/config.js` controls all emojis, developer IDs, default prefix, branding, and premium gates |
| **Moderation & Cases** | `/ban` (with auto-expiring tempbans), `/kick`, `/mute`, `/warn`, `/warnings`, `/case`, `/clear`, `/slowmode`, `/lock`, `/lockdown`, `/blacklist` |
| **Security & Anti-Nuke** | `/antinuke`, `/antispam`, `/antilink`, word blacklist & whitelist, and 3-layer role hierarchy checks |
| **Verification Suite** | `/verification` with Captcha, Adaptive, WebCheck (VPN/Alts), Passcode, and Allowlist modes |
| **Staff & Community** | `/ticket` (HTML transcripts), `/staffsetup`, `/staffmanage` (LOA/notes/strikes/VC & chat attendance/reminders), `/jointocreate` (16-button VC panel), `/reactionrole`, `/buttonrole`, `/dropdownrole`, `/rolepanel`, `/giveaway`, `/poll`, `/starboard`, `/birthday`, `/invite`, `/suggest`, `/revive`, `/boost`, `/bump`, `/autoresponder`, `/role` |
| **Leveling & Welcome** | `/rank` & `/leveling` (avatar-adaptive Canvas rank cards, XP, role rewards), `/welcome` (avatar-adaptive Canvas welcome banner + V2 card) |
| **Audit Logs & Snipe** | `/logs` (message deletes/edits, joins/leaves, bans/kicks, channel/role changes), `/snipe`, `/backup`, `/autopurge`, `/sticky`, `/branding` |
| **Economy & Fun** | `/profile`, `/cash`, `/daily`, `/transfer`, `/coinflip`, `/slot`, `/guessthenumber`, `/chatcount`, `/afk`, `/reminder` |
| **Premium System** | Per-guild premium tiers (`/premium`, `/grantpremium`, `/revokepremium`) gating advanced perks |
| **MongoDB Persistence** | Connects to `MONGO_URI` or falls back to embedded `mongodb-memory-server` (`./data/db`) |

---

## 📚 Command Categories (85 Total)

- **Community Management (34):** `/autopurge`, `/autoresponder`, `/autorole`, `/backup`, `/birthday`, `/boost`, `/branding`, `/bump`, `/buttonrole`, `/dropdownrole`, `/embed`, `/giveaway`, `/invite`, `/invites`, `/jointocreate`, `/leveling`, `/logs`, `/poll`, `/prefix`, `/premium`, `/rank`, `/reactionrole`, `/revive`, `/rolepanel`, `/stafflist`, `/staffmanage`, `/staffsetup`, `/starboard`, `/sticky`, `/suggest`, `/temprole`, `/ticket`, `/verification`, `/welcome`
- **Moderation (21):** `/antinuke`, `/antispam`, `/ban`, `/blacklist`, `/case`, `/clear`, `/friend`, `/girl`, `/guest`, `/kick`, `/lock`, `/lockdown`, `/mute`, `/slowmode`, `/staff`, `/unban`, `/unlock`, `/unmute`, `/vip`, `/warn`, `/warnings`
- **Extras & Utilities (11):** `/afk`, `/chatcount`, `/clone`, `/guessthenumber`, `/help`, `/reminder`, `/server`, `/setalias`, `/setchatchannel`, `/skipprefix`, `/snipe`
- **Developer & Owner (9):** `/botservers`, `/broadcast`, `/devstats`, `/diagnostics`, `/errorlogs`, `/grantpremium`, `/maintenance`, `/reload`, `/revokepremium`
- **Economy (7):** `/cash`, `/coinflip`, `/daily`, `/economyrules`, `/profile`, `/slot`, `/transfer`
- **Protection (1):** `/antilink`
- **Roles (2):** `/role`, `/roleconfig`

---

## 📁 Project Structure

```
friday-bot/
├── src/
│   ├── index.js                    ← Entry point: wires DB, client, handlers, scheduler
│   ├── config.js                   ← Centralized emojis, dev IDs, branding & premium gates
│   ├── deploy-commands.js          ← Registers slash commands globally (or per-guild)
│   │
│   ├── commands/
│   │   ├── community/              ← 34 community, leveling, ticket, staff, logs & verification commands
│   │   ├── developer/              ← 9 developer & premium management commands
│   │   ├── economy/                ← 7 economy & casino commands
│   │   ├── moderation/             ← 21 moderation, antinuke, case, lockdown & slowmode commands
│   │   ├── protection/             ← Anti-link command
│   │   ├── roles/                  ← Role management & config commands (/role, /roleconfig)
│   │   └── utility/                ← 11 utility commands (/help, /afk, /snipe, /reminder, etc.)
│   │
│   ├── events/                     ← ready, interactionCreate, messageCreate, messageDelete, messageUpdate, guildMemberAdd/Remove, voiceStateUpdate, etc.
│   ├── handlers/                   ← commandHandler, eventHandler, buttonHandler, selectMenuHandler, modalHandler
│   ├── models/                     ← Mongoose schemas (GuildSettings, Infraction, Ticket, Verification, Economy, etc.)
│   ├── services/                   ← database, moderationService, schedulerService, snipeService, premiumService, verificationService, joinToCreateService, etc.
│   └── utils/                      ← v2ComponentBuilder, embedBuilder, componentBuilder, permissions, commandHelper
│
├── .env.example                    ← Copy to .env and fill in your values
├── .gitignore
├── LICENSE
└── package.json
```

---

## 🚀 Quick Start

### Step 1 — Prerequisites

- **Node.js v18 or higher** — [Download here](https://nodejs.org)
- **MongoDB** *(optional)* — Either a [local install](https://www.mongodb.com/try/download/community) or [MongoDB Atlas](https://www.mongodb.com/atlas). If `MONGO_URI` is omitted, F.R.I.D.A.Y automatically uses an embedded database.
- A **Discord Bot Application** — Create one at the [Discord Developer Portal](https://discord.com/developers/applications)

### Step 2 — Installation

```bash
git clone https://github.com/arjunhellburn-dev/friday.git
cd friday-bot
npm install
```

### Step 3 — Configuration

Copy `.env.example` to `.env` and set your values:

```bash
cp .env.example .env
```

| Variable | Description |
|---|---|
| `DISCORD_TOKEN` | Bot token from Developer Portal → Bot |
| `CLIENT_ID` | Application ID from Developer Portal → General Information |
| `GUILD_ID` | *(Optional)* Deploy slash commands to a single test guild instead of globally |
| `MONGO_URI` | *(Optional)* MongoDB connection string; uses embedded local DB if unset |
| `DEVELOPER_IDS` | *(Optional)* Comma-separated Discord user IDs for developer commands |

### Step 4 — Register Slash Commands & Start

```bash
# Deploy slash commands
node src/deploy-commands.js

# Start the bot
node src/index.js
```

---

## 🛡️ Security Model

F.R.I.D.A.Y enforces three layers of permission checking on moderation commands:

1. **Discord's built-in check:** Commands set `setDefaultMemberPermissions()` so Discord restricts visibility and execution.
2. **F.R.I.D.A.Y's moderator check:** `isModerator()` in `src/utils/permissions.js` validates role position against `modRolePosition`.
3. **Role hierarchy check:** `canActOn()` prevents acting on users with equal or higher roles, re-validated when confirmation buttons are clicked.

---

## 📄 Licence

[MIT](./LICENSE) — **Club DevX Development** (Founder: Arjun Hellburn • Main Dev: Elvrekh Rainveil • Co-Devs: Arjun Hellburn, HellFire Black • Copyright Plan & Ideology: Elvrekh Rainveil).

---

*Built with ❤️ using discord.js v14, Components V2, and MongoDB.*
