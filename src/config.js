// ─────────────────────────────────────────────────────────────
//  src/config.js  —  Centralized F.R.I.D.A.Y Configuration
//
//  Edit emojis, developer IDs, default prefix, branding, and
//  feature toggles here in one place.
// ─────────────────────────────────────────────────────────────

const list = (v) => (v || '').split(',').map((x) => x.trim()).filter(Boolean);
const env = process.env;

const devIds = [...new Set([...list(env.DEVELOPER_IDS), ...list(env.DEV_USER_IDS)])];
const guildIds = [...new Set([...list(env.DEV_GUILD_IDS), ...list(env.GUILD_ID)])];

const config = {
  // Bot Developers / Owners (also falls back to Discord Application Owner)
  devUserIds: devIds,
  devGuildIds: guildIds,

  // Default text command prefix (per-guild overrides stored in DB via /prefix)
  defaultPrefix: env.DEFAULT_PREFIX || '!',

  // Default branding (per-guild overrides stored in DB via /branding)
  branding: {
    name: 'F.R.I.D.A.Y',
    accentColor: 0x5865F2,
    logoUrl: '',
    bannerUrl: '',
    footerText: 'F.R.I.D.A.Y',
  },

  // Optional feature gates (true = require guild premium)
  premiumCmds: {
    customBranding: false,
    unlimitedRolePanels: false,
    advancedStarboard: false,
    aiChatChannel: false,
    customPrefix: false,
    autoRole: false,
    joinToCreate: false,
  },

  supportGuildLink: env.SUPPORT_GUILD_LINK || '',

  // Centralized Emoji Map — swap any Unicode or custom <:name:id> emoji here
  emoji: {
    // General & Status
    success:  '✅',
    error:    '❌',
    warning:  '⚠️',
    info:     'ℹ️',
    loading:  '⏳',
    ping:     '📡',
    settings: '⚙️',
    premium:  '💎',
    clock:    '⏰',
    case:     '📁',
    log:      '📋',
    user:     '👤',
    mod:      '🛡️',

    // Moderation
    ban:      '🔨',
    kick:     '👢',
    mute:     '🔇',
    unmute:   '🔊',
    unban:    '✅',
    warn:     '⚠️',
    clear:    '🗑️',
    lock:     '🔒',
    unlock:   '🔓',

    // Community & Utilities
    ticket:      '🎫',
    giveaway:    '🎉',
    poll:        '📊',
    suggest:     '💡',
    starboard:   '⭐',
    birthday:    '🎂',
    invite:      '📨',
    leaderboard: '🏆',
    welcome:     '👋',
    reminder:    '⏰',
    clone:       '😎',
    chatcount:   '💬',

    // Economy
    coin:     '🪙',
    wallet:   '👛',
    bank:     '🏦',
    daily:    '🎁',
    slot:     '🎰',
    coinflip: '🪙',
    rules:    '📜',

    // Join-to-Create VC 16-Button Interface
    vcLock:     '🔒',
    vcUnlock:   '🔓',
    vcHide:     '🙈',
    vcUnhide:   '👁️',
    vcLimit:    '👥',
    vcInvite:   '📩',
    vcBan:      '🚫',
    vcPermit:   '✅',
    vcRename:   '✏️',
    vcBitrate:  '🎧',
    vcRegion:   '🌐',
    vcTemplate: '📑',
    vcChat:     '💬',
    vcWaiting:  '⏳',
    vcClaim:    '👑',
    vcTransfer: '🔄',

    // /help Categories
    catOverview:   '🏠',
    catEconomy:    '💰',
    catCommunity:  '🎉',
    catModeration: '🛡️',
    catProtection: '🔒',
    catRoles:      '🎭',
    catUtility:    '🧰',
    catDeveloper:  '🛠️',
  },
};

module.exports = config;
