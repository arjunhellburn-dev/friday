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

  // Feature gates (true = require guild premium, false = free for all)
  premiumCmds: {
    customBranding:          true,
    advancedTickets:         true,
    unlimitedRolePanels:     true,
    customPrefix:            true,
    unlimitedEmbedTemplates: true,
    dailyMultiplier:         true,
    advancedVerification:    true,
    advancedStaff:           true,
    serverBackups:           true,
    autoPurge:               true,
    stickyMessages:          true,
    advancedJTC:             false,
  },

  supportGuildLink: env.SUPPORT_GUILD_LINK || '',

  // Centralized Emoji Map — swap any Unicode or custom <:name:id> emoji here
  emoji: {
    // General & Status
    success:  '✅',
    error:    '❌',
    warning:  '<:friday_warn:1584469853690003476>',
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

    // Moderation & Protection
    ban:      '<:friday_ban:1584469857712341053>',
    kick:     '👢',
    mute:     '🔇',
    unmute:   '🔊',
    unban:    '<:friday_unban:1584469849554423828>',
    warn:     '<:friday_warn:1584469853690003476>',
    clear:    '🗑️',
    lock:     '🔒',
    unlock:   '🔓',
    antiLink: '<:friday_antilink:1584469845444001882>',
    antiNuke: '<:friday_antinuke:1584469864255594536>',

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
    vcBan:      '<:friday_ban:1584469857712341053>',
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
    catModeration: '<:friday_ban:1584469857712341053>',
    catProtection: '<:friday_antilink:1584469845444001882>',
    catRoles:      '🎭',
    catUtility:    '🧰',
    catDeveloper:  '🛠️',

    // Premium & Perks
    free:         '🆓',
    backup:       '💾',
    autopurge:    '🧹',
    sticky:       '📌',
    verification: '🛡️',
    staff:        '👥',
    branding:     '🎨',
    roles:        '🎭',
    prefix:       '⌨️',
    embed:        '📝',
  },
};

module.exports = config;
