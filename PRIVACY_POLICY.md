# Privacy Policy — F.R.I.D.A.Y Bot

**Effective Date:** January 1, 2027  
**Bot Name:** F.R.I.D.A.Y (*Fully Responsive Intelligent Discord Assistant for You*)

This Privacy Policy explains what data **F.R.I.D.A.Y** ("the Bot") collects, why it is collected, how it is stored, and how you can request its deletion.

---

## 1. Data We Collect
F.R.I.D.A.Y only collects and stores data strictly necessary to provide its configured server features:

### A. Server (Guild) Configuration Data
- Server ID (`guildId`), custom prefix, channel IDs (welcome, mod-log, audit log, boost, bump, revive, ticket, verification, staff channels), role IDs (auto-role, staff tiers, level rewards, muted/verified roles), and feature toggles.
- Custom autoresponder triggers/responses, sticky messages, embed templates, and server backups (channel/role structure snapshots created via `/backup`).

### B. User & Member Data
- **Moderation & Security:** User IDs, moderator IDs, infraction reasons, timestamps, and durations for bans, mutes, warns, and cases.
- **Leveling & Activity:** User IDs, XP, level, message counts (`/chatcount`, `/rank`), and voice channel session durations/attendance for configured staff (`/staffmanage`).
- **Economy & Social:** Virtual coin balances, daily streaks, birthdays (`/birthday`), AFK statuses, and user-created reminders (`/reminder`).
- **Tickets & Suggestions:** Ticket channel IDs, creator/claimer IDs, transcripts (when generated), and suggestion content/votes.
- **Verification:** Verification session status and allowlist/passcode configurations.

### C. Message Content & Events
- **Message Content Intent:** Message content is processed **in real time** in memory for prefix commands, anti-spam, anti-link, word blacklist filtering, autoresponders, leveling XP, and chatbot responses.
- **Message Logs & Snipe:** When a server enables `/logs` or `/snipe`, deleted or edited message content (along with author ID, channel ID, and attachment names) may be forwarded to the server's designated log channel or temporarily cached in memory for `/snipe`. F.R.I.D.A.Y does **not** permanently store bulk chat history in its database.

### D. Error & Diagnostic Logs
- If a command or event encounters an error, F.R.I.D.A.Y may record the error message, stack trace, command name, server ID, and user ID for debugging. These error logs automatically expire and are deleted after **14 days**.

---

## 2. How We Use Your Data
Collected data is used exclusively to:
- Execute moderation, protection (anti-nuke, anti-spam, anti-link), verification, and logging features.
- Maintain per-server leaderboards, economy balances, staff attendance records, tickets, giveaways, and reminders.
- Diagnose and fix bugs or abuse.

We do **not** sell, rent, trade, or share your data with third-party advertisers or data brokers.

---

## 3. Data Storage & Retention
- Data is stored in **MongoDB** (either the host's configured MongoDB instance or local embedded storage) with access restricted to the Bot host/operators.
- **Automatic Expiration:** Error logs expire after **14 days**. Staff daily activity entries are capped to the most recent **60 days** per staff record. Temporary roles/bans and reminders are cleared or deactivated upon expiration.
- **In-Memory Caches:** Anti-spam, anti-link, AFK, XP cooldowns, and `/snipe` caches are stored in volatile memory and cleared when the Bot restarts.

---

## 4. Data Removal & Your Rights
You may request deletion of your personal data (such as birthday, reminders, economy profile, or leveling data) or server configuration data at any time:
- **Self-Service:** Commands such as `/birthday remove`, `/backup`, `/autoresponder remove`, and `/chatcount reset` allow immediate removal of specific data.
- **Full Deletion Request:** Contact the Bot owner/administrator via the support server or GitHub repository with your Discord User ID or Server ID to request complete data deletion.

---

## 5. Third-Party Services
F.R.I.D.A.Y operates on the **Discord API** and is subject to [Discord's Privacy Policy](https://discord.com/privacy). When fetching user avatars for dynamic welcome banners or rank cards, requests are made directly to Discord's CDN (`cdn.discordapp.com`).

---

## 6. Changes to This Policy
We may update this Privacy Policy as new features are added. Any updates will be reflected with a new Effective Date at the top of this document.

---

## 7. Contact
For privacy inquiries or data deletion requests, please reach out via:  
- **GitHub:** https://github.com/arjunhellburn-dev/friday
