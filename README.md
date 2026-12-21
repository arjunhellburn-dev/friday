# F.R.I.D.A.Y — Fully Responsive Intelligent Discord Assistant for You

> *"Fast, precise, and always in control of the server environment."*

F.R.I.D.A.Y is a production-ready Discord moderation bot built on **discord.js v14**, **MongoDB**, and a clean modular architecture designed to scale from a small community server to a guild with tens of thousands of members.

---

## ✨ Features at a Glance

| Feature | Details |
|---|---|
| **Slash Commands** | `/ban`, `/kick`, `/mute`, `/unmute`, `/unban`, `/warn`, `/warnings`, `/clear`, `/lock`, `/unlock` |
| **Component V2 UI** | Confirmation embeds, Buttons, Select menus, Modals for custom input |
| **Case ID System** | Every action gets a unique per-guild case number for easy reference |
| **Mod-Log Channel** | Rich log embeds posted after every action |
| **DM Notifications** | Optional DMs to punished users with reason and duration |
| **Role Hierarchy** | Enforces Discord's own hierarchy — you can't punish your superiors |
| **MongoDB Persistence** | Full infraction history, guild settings, case tracking |
| **Graceful Shutdown** | Handles SIGTERM/SIGINT cleanly for pm2, Docker, and Railway |

---

## 📁 Project Structure

```
friday-bot/
├── src/
│   ├── index.js                    ← Entry point: wires DB, client, handlers
│   ├── deploy-commands.js          ← Run once to register slash commands
│   │
│   ├── commands/
│   │   └── moderation/
│   │       ├── ban.js              ← /ban (temp & permanent)
│   │       ├── unban.js            ← /unban
│   │       ├── kick.js             ← /kick
│   │       ├── mute.js             ← /mute (Discord timeout)
│   │       ├── unmute.js           ← /unmute
│   │       ├── warn.js             ← /warn
│   │       ├── warnings.js         ← /warnings (infraction history)
│   │       ├── clear.js            ← /clear (bulk delete)
│   │       ├── lock.js             ← /lock
│   │       └── unlock.js           ← /unlock
│   │
│   ├── events/
│   │   ├── ready.js                ← Bot startup, presence rotation
│   │   ├── interactionCreate.js    ← Routes commands, buttons, menus, modals
│   │   └── guildMemberAdd.js       ← Member join hook
│   │
│   ├── handlers/
│   │   ├── commandHandler.js       ← Auto-loads all command files
│   │   ├── eventHandler.js         ← Auto-loads all event files
│   │   ├── buttonHandler.js        ← Confirm/Cancel/Appeal button logic
│   │   ├── selectMenuHandler.js    ← Reason preset select menu logic
│   │   └── modalHandler.js         ← Custom reason/duration modal logic
│   │
│   ├── models/
│   │   ├── Infraction.js           ← MongoDB schema for mod actions
│   │   └── GuildSettings.js        ← Per-guild configuration schema
│   │
│   ├── services/
│   │   ├── database.js             ← MongoDB connection
│   │   └── moderationService.js    ← Core business logic (ban, kick, mute…)
│   │
│   └── utils/
│       ├── embedBuilder.js         ← All embed/visual design in one place
│       ├── componentBuilder.js     ← All buttons, menus, modals in one place
│       ├── permissions.js          ← All permission & hierarchy checks
│       └── commandHelper.js        ← Shared multi-step confirmation flow
│
├── .env.example                    ← Copy to .env and fill in your values
├── .gitignore
└── package.json
```

---

## 🚀 Quick Start

### Step 1 — Prerequisites

You need the following installed on your machine:

- **Node.js v18 or higher** — [Download here](https://nodejs.org)
- **MongoDB** — Either a [local install](https://www.mongodb.com/try/download/community) or a free [MongoDB Atlas](https://www.mongodb.com/atlas) cluster
- A **Discord Bot Application** — Create one at the [Discord Developer Portal](https://discord.com/developers/applications)

### Step 2 — Installation

```bash
git clone <your-repo-url>
cd friday-bot
npm install
```

### Step 3 — Configuration

Copy the example environment file and fill in your values:

```bash
cp .env.example .env
```

Open `.env` in your editor and set:

| Variable | How to get it |
|---|---|
| `DISCORD_TOKEN` | Developer Portal → Your App → Bot → Reset Token |
| `CLIENT_ID` | Developer Portal → Your App → General Information → Application ID |
| `GUILD_ID` | Right-click your server in Discord → Copy Server ID (requires Developer Mode) |
| `MONGO_URI` | Either `mongodb://localhost:27017/friday` or your Atlas connection string |
| `MOD_LOG_CHANNEL_ID` | Right-click the channel in Discord → Copy Channel ID |

### Step 4 — Invite the Bot

Go to Developer Portal → Your App → OAuth2 → URL Generator. Select the following scopes:

- `bot`
- `applications.commands`

And the following bot permissions:

- `Ban Members`, `Kick Members`, `Moderate Members`, `Manage Messages`, `Manage Channels`, `Send Messages`, `Embed Links`, `Read Message History`, `View Channels`

Use the generated URL to invite F.R.I.D.A.Y to your server.

### Step 5 — Register Slash Commands

This step pushes your command definitions to Discord's API so they appear in the `/` menu:

```bash
npm run deploy
```

During development (with `GUILD_ID` set), commands appear instantly. For production (without `GUILD_ID`), it can take up to 1 hour to propagate globally.

### Step 6 — Start the Bot

```bash
# Development (auto-restarts on file changes)
npm run dev

# Production
npm start
```

---

## 🎨 How the UI Flow Works

Understanding the interaction lifecycle is key to extending F.R.I.D.A.Y. Here's what happens when a moderator runs `/ban @user`:

```
1.  Moderator types  /ban @someuser reason:"spamming" duration:"7d"
                         │
2.  Discord fires interactionCreate event
                         │
3.  interactionCreate.js routes to ban.js → execute()
                         │
4.  ban.js parses options, calls initModerationFlow()
                         │
5.  commandHelper.js:
    ├── Defers reply (ephemeral — only mod sees it)
    ├── Resolves target as GuildMember
    ├── Checks moderator has permission to moderate
    ├── Checks moderator outranks target (hierarchy)
    ├── Checks bot has BAN_MEMBERS permission
    ├── Stores pending action in client.pendingActions Map
    └── Sends confirmation embed + ✅ Confirm | ❌ Cancel buttons
                         │
6.  Moderator clicks ✅ Confirm
                         │
7.  Discord fires another interactionCreate → buttonHandler.js
    ├── Looks up pending action by key (interaction ID)
    ├── Re-validates moderator permissions at execution time
    └── Calls moderationService.ban()
                         │
8.  moderationService.ban():
    ├── DMs the target user (if enabled)
    ├── Calls guild.bans.create() via Discord API
    ├── Creates Infraction document in MongoDB
    └── Posts rich log embed to mod-log channel
                         │
9.  buttonHandler.js updates the ephemeral message
    with the completed modActionEmbed (case ID shown)
```

---

## 🔧 Adding New Commands

Because the command handler auto-discovers files, adding a new command is straightforward:

1. Create a new file in `src/commands/moderation/` (or a new subfolder).
2. Export an object with two keys: `data` (a `SlashCommandBuilder`) and `execute` (an async function).
3. Run `npm run deploy` to register it with Discord.
4. Restart the bot.

That's it — no registration arrays, no imports to update.

---

## 🗄️ Database Schema

### Infractions Collection

Every moderation action creates one document:

```js
{
  caseId:       Number,    // Per-guild auto-increment (1, 2, 3…)
  guildId:      String,    // The guild this happened in
  targetId:     String,    // Discord ID of the punished user
  targetTag:    String,    // "User#1234" — preserved if they leave
  moderatorId:  String,
  moderatorTag: String,
  type:         String,    // 'BAN' | 'TEMPBAN' | 'KICK' | 'MUTE' | 'UNMUTE' | 'UNBAN' | 'WARN'
  reason:       String,
  duration:     Number,    // ms; null = permanent
  expiresAt:    Date,      // null for permanent
  active:       Boolean,   // false once expired or lifted
  createdAt:    Date,      // Mongoose auto-field
  updatedAt:    Date,
}
```

### GuildSettings Collection

```js
{
  guildId:         String,
  modLogChannelId: String,   // Where to post logs
  notifyOnPunish:  Boolean,  // DM punished users?
  modRolePosition: Number,   // Min role position for mod commands
  reasonPresets:   [String], // Shown in select menu during confirmation
}
```

---

## 🛡️ Security Model

F.R.I.D.A.Y enforces three layers of permission checking on every moderation command:

**Layer 1 — Discord's built-in check**: Every command sets `setDefaultMemberPermissions()`, so Discord itself will refuse to show or execute the command for users lacking that permission. This is the first line of defence.

**Layer 2 — F.R.I.D.A.Y's moderator check**: `isModerator()` in `permissions.js` checks the actor's role position against the guild's configured `modRolePosition`. This lets you define "what counts as staff" independently of Discord's permission system.

**Layer 3 — Role hierarchy check**: `canActOn()` ensures you cannot punish users whose highest role is equal to or above yours. This mirrors Discord's own rule and prevents moderators from abusing their position against peers or admins.

The permission check is also re-run at the moment the **Confirm button is clicked**, not just when the command is invoked. This closes a race condition where a moderator's permissions could be revoked in the 15-minute window between invoking the command and clicking Confirm.

---

## 🚢 Deploying to Production

### Using pm2

```bash
npm install -g pm2
pm2 start src/index.js --name friday
pm2 save
pm2 startup
```

### Using Docker

```dockerfile
FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY src/ ./src/
CMD ["node", "src/index.js"]
```

### Environment Variables for Railway / Render / Heroku

Set the same variables from `.env.example` in your platform's environment dashboard. Use a [MongoDB Atlas](https://www.mongodb.com/atlas) free cluster for the database.

---

## 🔭 Roadmap

- **Auto-Moderation**: Spam detection, link filtering, bad-word list with automatic punishment escalation
- **Appeal System**: Full in-bot appeal flow via modals, with moderator review queue
- **Config Command**: `/config` to update guild settings without touching the database directly
- **Paginated Warnings**: Next/Previous buttons on `/warnings` for users with large histories
- **Scheduled Tasks**: Background job to automatically expire temp-bans when `expiresAt` passes
- **Audit Log Sync**: On startup, sync Discord's built-in audit log with the infractions collection

---

## 📄 Licence

[MIT](./LICENSE) — **Club DevX Development** (Founder: Arjun Hellburn • Main Dev: Elvrekh Rainveil • Co-Devs: Arjun Hellburn, HellFire Black • Copyright Plan & Ideology: Elvrekh Rainveil). Do whatever you want, but please don't remove the attribution if you redistribute it.

---

*Built with ❤️ using discord.js v14 and MongoDB.*