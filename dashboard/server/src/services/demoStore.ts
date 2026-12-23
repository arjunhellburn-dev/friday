// Seeded in-memory store for Local Demo / Preview Mode.
// Mirrors F.R.I.D.A.Y's exact Mongoose schemas so the UI behaves identically
// whether connected to live MongoDB + Discord or running in Demo Mode.

export interface DemoGuild {
  id: string;
  name: string;
  icon: string | null;
  owner: boolean;
  permissions: string;
  botPresent: boolean;
  memberCount: number;
  onlineCount: number;
  premiumTier: 'free' | 'basic' | 'pro' | 'lifetime';
}

export const DEMO_USER = {
  id: '100000000000000001',
  username: 'arjunhellburn',
  global_name: 'Arjun Hellburn',
  avatar: null,
  isDemo: true,
  isDeveloper: true,
};

export const demoGuilds: DemoGuild[] = [
  {
    id: '120000000000000001',
    name: "Hellburn's Club",
    icon: null,
    owner: true,
    permissions: '8',
    botPresent: true,
    memberCount: 2840,
    onlineCount: 412,
    premiumTier: 'lifetime',
  },
  {
    id: '120000000000000002',
    name: 'Club DevX HQ',
    icon: null,
    owner: true,
    permissions: '8',
    botPresent: true,
    memberCount: 1120,
    onlineCount: 189,
    premiumTier: 'pro',
  },
  {
    id: '120000000000000003',
    name: 'Starter Community (Free)',
    icon: null,
    owner: true,
    permissions: '8',
    botPresent: true,
    memberCount: 310,
    onlineCount: 42,
    premiumTier: 'free',
  },
  {
    id: '120000000000000004',
    name: 'Cyberia Lounge',
    icon: null,
    owner: false,
    permissions: '32',
    botPresent: false,
    memberCount: 640,
    onlineCount: 74,
    premiumTier: 'free',
  },
];

export const demoResourcesByGuild: Record<
  string,
  {
    channels: Array<{ id: string; name: string; type: number }>;
    roles: Array<{ id: string; name: string; color: number; position: number; managed: boolean }>;
  }
> = {
  '120000000000000001': {
    channels: [
      { id: 'c1', name: 'announcements', type: 0 },
      { id: 'c2', name: 'general-chat', type: 0 },
      { id: 'c3', name: 'welcome-gate', type: 0 },
      { id: 'c4', name: 'mod-logs', type: 0 },
      { id: 'c5', name: 'antinuke-alerts', type: 0 },
      { id: 'c6', name: 'ticket-support', type: 0 },
      { id: 'c7', name: 'starboard', type: 0 },
      { id: 'c8', name: 'suggestions', type: 0 },
      { id: 'c9', name: 'verify-here', type: 0 },
      { id: 'c10', name: 'Join to Create', type: 2 },
      { id: 'c11', name: 'Support Tickets', type: 4 },
      { id: 'c12', name: 'Temp Voice', type: 4 },
    ],
    roles: [
      { id: 'r1', name: 'Founder', color: 0x00e5ff, position: 10, managed: false },
      { id: 'r2', name: 'Senior Staff', color: 0x5865f2, position: 8, managed: false },
      { id: 'r3', name: 'Moderator', color: 0x3b82f6, position: 6, managed: false },
      { id: 'r4', name: 'Support Team', color: 0x10b981, position: 5, managed: false },
      { id: 'r5', name: 'VIP', color: 0xf59e0b, position: 4, managed: false },
      { id: 'r6', name: 'Friend', color: 0xec4899, position: 3, managed: false },
      { id: 'r7', name: 'Verified Member', color: 0x22c55e, position: 2, managed: false },
      { id: 'r8', name: 'Guest', color: 0x94a3b8, position: 1, managed: false },
      { id: 'r9', name: 'Unverified', color: 0x64748b, position: 1, managed: false },
    ],
  },
  '120000000000000002': {
    channels: [
      { id: 'd1', name: 'dev-general', type: 0 },
      { id: 'd2', name: 'bot-logs', type: 0 },
      { id: 'd3', name: 'welcome', type: 0 },
      { id: 'd4', name: 'verify', type: 0 },
      { id: 'd5', name: 'tickets', type: 0 },
    ],
    roles: [
      { id: 'dr1', name: 'Core Dev', color: 0x00e5ff, position: 9, managed: false },
      { id: 'dr2', name: 'Mod', color: 0x5865f2, position: 5, managed: false },
      { id: 'dr3', name: 'Member', color: 0x22c55e, position: 2, managed: false },
    ],
  },
};

function makeDefaultGuildSettings(guildId: string, name: string) {
  return {
    guildId,
    modLogChannelId: guildId === '120000000000000001' ? 'c4' : 'd2',
    notifyOnPunish: true,
    modRolePosition: 5,
    reasonPresets: [
      'Spamming',
      'Hate speech',
      'Harassment',
      'NSFW content',
      'Impersonation',
      'Raiding',
      'Other (specify)',
    ],
    roleGiving: {
      staffRoleId: guildId === '120000000000000001' ? 'r3' : 'dr2',
      friendRoleId: guildId === '120000000000000001' ? 'r6' : null,
      vipRoleId: guildId === '120000000000000001' ? 'r5' : null,
      guestRoleId: guildId === '120000000000000001' ? 'r8' : null,
      girlRoleId: null,
      requiredRolePosition: 4,
      logActions: true,
    },
    tickets: {
      enabled: true,
      categoryId: 'c11',
      logChannelId: 'c4',
      supportRoleId: 'r4',
      panelChannelId: 'c6',
      ticketCount: 47,
      maxOpenPerUser: 2,
      dmTranscript: true,
      requireModal: true,
      categories: [
        { name: 'General Support', emoji: '🎫', description: 'Questions & server help', supportRoleId: 'r4', categoryId: 'c11' },
        { name: 'Ban Appeal', emoji: '⚖️', description: 'Appeal a moderation action', supportRoleId: 'r3', categoryId: 'c11' },
        { name: 'Partnership', emoji: '🤝', description: 'Collaborations & sponsorships', supportRoleId: 'r2', categoryId: 'c11' },
      ],
    },
    autoRole: {
      enabled: true,
      humanRoleIds: [guildId === '120000000000000001' ? 'r7' : 'dr3'],
      botRoleIds: [],
    },
    suggestions: { enabled: true, channelId: 'c8', logChannelId: 'c4', count: 29 },
    starboard: { enabled: true, channelId: 'c7', threshold: 3, emoji: '⭐', selfStar: false },
    birthdays: { enabled: true, channelId: 'c2', roleId: null, lastCheckedDate: '2026-12-23' },
    joinToCreate: { enabled: true, triggerChannelId: 'c10', categoryId: 'c12', defaultName: "{user}'s VC", userLimit: 6 },
    prefix: '!',
    welcome: {
      enabled: true,
      channelId: guildId === '120000000000000001' ? 'c3' : 'd3',
      useV2: true,
      title: `Welcome to ${name}!`,
      description: 'Hey {user}, welcome to **{server}**! You are member **#{memberCount}**. Check out #verify-here to unlock full access.',
      color: '#00E5FF',
      bannerUrl: null,
      showThumbnail: true,
      dmEnabled: false,
      dmMessage: 'Welcome to **{server}**, {user.name}! Enjoy your stay.',
    },
    branding: {
      logoUrl: null,
      bannerUrl: null,
      accentColor: '#5865F2',
      footerText: 'F.R.I.D.A.Y • Stark-Tech Security',
    },
    chatCountEnabled: true,
    skipPrefixChannels: ['c2'],
    chatChannelId: 'c2',
    verification: {
      enabled: true,
      type: 'adaptive',
      unverifiedRoleId: 'r9',
      verifiedRoleId: 'r7',
      channelId: 'c9',
      captcha: { color: '#00E5FF', length: 6, lines: 4, sensitive: false, numbers: true, timeoutSec: 120 },
      adaptive: { strictness: 'medium' },
      webcheck: { blockVpn: true, altAction: 'block' },
      passcodes: ['FRIDAY-2026'],
      allowlist: [],
      stats: { totalVerified: 1428, totalFailed: 64, totalBlocked: 19 },
    },
    auditLogs: { enabled: true, channelId: 'c4', logDeletes: true, logEdits: true },
  };
}

function makeDefaultProtection(guildId: string) {
  return {
    guildId,
    antiNuke: {
      enabled: true,
      whitelist: ['100000000000000001'],
      punishment: 'strip_roles',
      logChannelId: 'c5',
      thresholds: {
        channelDelete: { count: 2, window: 10000 },
        channelCreate: { count: 4, window: 10000 },
        roleDelete: { count: 2, window: 10000 },
        roleCreate: { count: 4, window: 10000 },
        ban: { count: 5, window: 15000 },
        kick: { count: 5, window: 15000 },
        webhookCreate: { count: 3, window: 15000 },
        dangerousPermission: { count: 2, window: 10000 },
        botAdd: { count: 2, window: 60000 },
      },
    },
    antiSpam: {
      enabled: true,
      whitelist: ['100000000000000001'],
      exemptRoles: ['r1', 'r2', 'r3'],
      exemptChannels: ['c2'],
      punishments: [
        { infractions: 1, type: 'warn', duration: null },
        { infractions: 2, type: 'mute', duration: 300000 },
        { infractions: 3, type: 'mute', duration: 1800000 },
        { infractions: 4, type: 'kick', duration: null },
        { infractions: 5, type: 'ban', duration: null },
      ],
      infractionDecayMs: 3600000,
      thresholds: {
        messageRate: { count: 7, window: 5000 },
        duplicates: { count: 3, window: 10000 },
        mentionsPerMsg: 5,
        emojisPerMsg: 15,
        linksPerMsg: 3,
        newlinesPerMsg: 10,
        charRepeat: 20,
        attachments: { count: 5, window: 10000 },
        inviteLinks: true,
      },
      deleteMessages: true,
      logChannelId: 'c4',
    },
    wordBlacklist: {
      enabled: true,
      exemptRoles: ['r1', 'r2'],
      exemptChannels: [],
      logChannelId: 'c4',
      entries: [
        { pattern: 'free-nitro-scam', matchType: 'contains', severity: 'critical', action: 'ban', duration: null, addedBy: 'arjunhellburn' },
        { pattern: 'discord.gg/', matchType: 'contains', severity: 'high', action: 'mute', duration: 600000, addedBy: 'arjunhellburn' },
        { pattern: 'spamword', matchType: 'exact', severity: 'low', action: 'delete', duration: null, addedBy: 'elvrekh' },
      ],
    },
  };
}

export const demoGuildSettings: Record<string, ReturnType<typeof makeDefaultGuildSettings>> = {
  '120000000000000001': makeDefaultGuildSettings('120000000000000001', "Hellburn's Club"),
  '120000000000000002': makeDefaultGuildSettings('120000000000000002', 'Club DevX HQ'),
};

export const demoProtectionSettings: Record<string, ReturnType<typeof makeDefaultProtection>> = {
  '120000000000000001': makeDefaultProtection('120000000000000001'),
  '120000000000000002': makeDefaultProtection('120000000000000002'),
};

export const demoInfractions = [
  {
    caseId: 104,
    guildId: '120000000000000001',
    targetId: '880000000000000041',
    targetTag: 'raidbot_99#0000',
    moderatorId: '100000000000000001',
    moderatorTag: 'arjunhellburn',
    type: 'BAN',
    reason: 'Automated Anti-Nuke trigger: mass webhook creation',
    duration: null,
    expiresAt: null,
    active: true,
    createdAt: new Date(Date.now() - 1000 * 60 * 35).toISOString(),
  },
  {
    caseId: 103,
    guildId: '120000000000000001',
    targetId: '880000000000000042',
    targetTag: 'neon_ghost',
    moderatorId: '100000000000000002',
    moderatorTag: 'elvrekh_rainveil',
    type: 'MUTE',
    reason: 'Mention spam in #general-chat',
    duration: 1800000,
    expiresAt: new Date(Date.now() + 1000 * 60 * 20).toISOString(),
    active: true,
    createdAt: new Date(Date.now() - 1000 * 60 * 140).toISOString(),
  },
  {
    caseId: 102,
    guildId: '120000000000000001',
    targetId: '880000000000000043',
    targetTag: 'pixel_drifter',
    moderatorId: '100000000000000001',
    moderatorTag: 'arjunhellburn',
    type: 'WARN',
    reason: 'Posting unapproved invite links',
    duration: null,
    expiresAt: null,
    active: true,
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 6).toISOString(),
  },
  {
    caseId: 101,
    guildId: '120000000000000001',
    targetId: '880000000000000044',
    targetTag: 'shadow_byte',
    moderatorId: '100000000000000003',
    moderatorTag: 'hellfire_black',
    type: 'TEMPBAN',
    reason: 'Repeated harassment after 2 warnings',
    duration: 86400000 * 3,
    expiresAt: new Date(Date.now() + 86400000 * 2).toISOString(),
    active: true,
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 24).toISOString(),
  },
  {
    caseId: 100,
    guildId: '120000000000000001',
    targetId: '880000000000000045',
    targetTag: 'nova_spark',
    moderatorId: '100000000000000002',
    moderatorTag: 'elvrekh_rainveil',
    type: 'KICK',
    reason: 'Alt account evasion',
    duration: null,
    expiresAt: null,
    active: false,
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 48).toISOString(),
  },
];

export const demoTickets = [
  {
    _id: 'tkt_047',
    guildId: '120000000000000001',
    ticketNumber: 47,
    channelId: '990000000000000047',
    userId: '880000000000000071',
    claimedBy: '100000000000000002',
    categoryName: 'Ban Appeal',
    priority: 'high',
    status: 'open',
    topic: 'Requesting review for Case #101',
    rating: null,
    createdAt: new Date(Date.now() - 1000 * 60 * 28).toISOString(),
  },
  {
    _id: 'tkt_046',
    guildId: '120000000000000001',
    ticketNumber: 46,
    channelId: '990000000000000046',
    userId: '880000000000000072',
    claimedBy: null,
    categoryName: 'General Support',
    priority: 'normal',
    status: 'open',
    topic: 'Role sync issue after server boost',
    rating: null,
    createdAt: new Date(Date.now() - 1000 * 60 * 95).toISOString(),
  },
  {
    _id: 'tkt_045',
    guildId: '120000000000000001',
    ticketNumber: 45,
    channelId: '990000000000000045',
    userId: '880000000000000073',
    claimedBy: '100000000000000001',
    categoryName: 'Partnership',
    priority: 'low',
    status: 'closed',
    topic: 'Cross-community event inquiry',
    rating: 5,
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 18).toISOString(),
  },
];

export const demoEconomyLeaderboard = [
  { guildId: '120000000000000001', userId: '100000000000000001', username: 'arjunhellburn', wallet: 14250, bank: 84000, dailyStreak: 21, totalWon: 61200, totalLost: 18400, gamesPlayed: 94 },
  { guildId: '120000000000000001', userId: '100000000000000002', username: 'elvrekh_rainveil', wallet: 9800, bank: 62500, dailyStreak: 14, totalWon: 44800, totalLost: 15900, gamesPlayed: 71 },
  { guildId: '120000000000000001', userId: '100000000000000003', username: 'hellfire_black', wallet: 6400, bank: 41000, dailyStreak: 9, totalWon: 29100, totalLost: 12300, gamesPlayed: 52 },
  { guildId: '120000000000000001', userId: '880000000000000071', username: 'stark_protocol', wallet: 4120, bank: 22000, dailyStreak: 5, totalWon: 14500, totalLost: 8900, gamesPlayed: 33 },
  { guildId: '120000000000000001', userId: '880000000000000072', username: 'cypher_zero', wallet: 2890, bank: 15400, dailyStreak: 3, totalWon: 9200, totalLost: 6100, gamesPlayed: 24 },
];

export const demoRoleMenus = [
  {
    _id: 'rm_1',
    guildId: '120000000000000001',
    channelId: 'c3',
    messageId: '130000000000000001',
    type: 'button',
    title: 'Notification & Interest Roles',
    description: 'Select the pings you want to receive from F.R.I.D.A.Y.',
    color: '#00E5FF',
    items: [
      { roleId: 'r5', emoji: '💎', label: 'VIP Updates', style: 'Primary' },
      { roleId: 'r7', emoji: '🛡️', label: 'Security Alerts', style: 'Success' },
      { roleId: 'r8', emoji: '🎮', label: 'Game Nights', style: 'Secondary' },
    ],
  },
  {
    _id: 'rm_2',
    guildId: '120000000000000001',
    channelId: 'c2',
    messageId: '130000000000000002',
    type: 'dropdown',
    title: 'Region & Platform Selector',
    description: 'Pick your primary region and platform.',
    color: '#5865F2',
    items: [
      { roleId: 'r7', emoji: '🌐', label: 'Asia / IST', description: 'South Asia timezone' },
      { roleId: 'r8', emoji: '🇺🇸', label: 'North America', description: 'NA servers' },
    ],
  },
];

export const demoGiveaways = [
  {
    _id: 'gw_1',
    guildId: '120000000000000001',
    channelId: 'c1',
    messageId: '140000000000000001',
    hostId: '100000000000000001',
    prize: 'Discord Nitro (1 Month)',
    winnerCount: 2,
    entries: Array.from({ length: 142 }, (_, i) => `u_${i}`),
    winners: [],
    endsAt: new Date(Date.now() + 86400000 * 2).toISOString(),
    ended: false,
  },
];

export const demoBotConfig = {
  key: 'global',
  maintenance: {
    enabled: false,
    reason: 'F.R.I.D.A.Y is currently undergoing scheduled maintenance. Please try again later.',
    updatedBy: null as string | null,
    updatedAt: null as string | null,
  },
  developerIds: ['100000000000000001'],
};

export const demoPremiumRecords = [
  {
    targetId: '120000000000000001',
    targetType: 'guild',
    tier: 'lifetime',
    grantedBy: '100000000000000001',
    expiresAt: null,
    active: true,
    notes: 'Founder Home Guild',
  },
  {
    targetId: '120000000000000002',
    targetType: 'guild',
    tier: 'pro',
    grantedBy: '100000000000000001',
    expiresAt: new Date(Date.now() + 86400000 * 45).toISOString(),
    active: true,
    notes: 'DevX Partner Cluster',
  },
];

export const demoErrorLogs = [
  {
    _id: 'err_1',
    source: 'interactionCreate.ticketModal',
    message: 'DiscordAPIError[10003]: Unknown Channel (ticket-044 was manually deleted)',
    guildId: '120000000000000001',
    userId: '880000000000000072',
    commandName: 'ticket',
    createdAt: new Date(Date.now() - 1000 * 60 * 50).toISOString(),
  },
  {
    _id: 'err_2',
    source: 'verificationService.webcheck',
    message: 'Timeout waiting for IP reputation check (fallback to allow)',
    guildId: '120000000000000002',
    userId: '880000000000000099',
    commandName: 'verification',
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 5).toISOString(),
  },
];

export function getOrCreateDemoGuildSettings(guildId: string) {
  if (!demoGuildSettings[guildId]) {
    const guild = demoGuilds.find((g) => g.id === guildId);
    demoGuildSettings[guildId] = makeDefaultGuildSettings(guildId, guild?.name || 'Discord Server');
  }
  return demoGuildSettings[guildId];
}

export function getOrCreateDemoProtection(guildId: string) {
  if (!demoProtectionSettings[guildId]) {
    demoProtectionSettings[guildId] = makeDefaultProtection(guildId);
  }
  return demoProtectionSettings[guildId];
}
