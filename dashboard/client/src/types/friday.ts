export interface UserSession {
  id: string;
  username: string;
  global_name?: string | null;
  avatar: string | null;
  isDemo: boolean;
  isDeveloper: boolean;
}

export interface GuildSummary {
  id: string;
  name: string;
  icon: string | null;
  owner: boolean;
  permissions: string;
  botPresent: boolean;
  memberCount?: number;
  onlineCount?: number;
  premiumTier: 'free' | 'basic' | 'pro' | 'lifetime';
}

export interface DiscordChannel {
  id: string;
  name: string;
  type: number;
}

export interface DiscordRole {
  id: string;
  name: string;
  color: number;
  position: number;
  managed: boolean;
}

export interface GuildSettings {
  guildId: string;
  modLogChannelId: string | null;
  notifyOnPunish: boolean;
  modRolePosition: number;
  reasonPresets: string[];
  roleGiving: {
    staffRoleId: string | null;
    friendRoleId: string | null;
    vipRoleId: string | null;
    guestRoleId: string | null;
    girlRoleId: string | null;
    requiredRolePosition: number;
    logActions: boolean;
  };
  tickets: {
    enabled: boolean;
    categoryId: string | null;
    logChannelId: string | null;
    supportRoleId: string | null;
    panelChannelId: string | null;
    ticketCount: number;
    maxOpenPerUser: number;
    dmTranscript: boolean;
    requireModal: boolean;
    categories: Array<{
      name: string;
      emoji: string;
      description: string;
      supportRoleId: string | null;
      categoryId: string | null;
    }>;
  };
  autoRole: {
    enabled: boolean;
    humanRoleIds: string[];
    botRoleIds: string[];
  };
  suggestions: {
    enabled: boolean;
    channelId: string | null;
    logChannelId: string | null;
    count: number;
  };
  starboard: {
    enabled: boolean;
    channelId: string | null;
    threshold: number;
    emoji: string;
    selfStar: boolean;
  };
  joinToCreate: {
    enabled: boolean;
    triggerChannelId: string | null;
    categoryId: string | null;
    defaultName: string;
    userLimit: number;
  };
  prefix: string;
  welcome: {
    enabled: boolean;
    channelId: string | null;
    useV2: boolean;
    title: string;
    description: string;
    color: string;
    bannerUrl: string | null;
    showThumbnail: boolean;
    dmEnabled: boolean;
    dmMessage: string;
  };
  branding: {
    logoUrl: string | null;
    bannerUrl: string | null;
    accentColor: string;
    footerText: string;
  };
  verification: {
    enabled: boolean;
    type: 'button' | 'captcha' | 'passcode' | 'allowlist' | 'adaptive' | 'webcheck';
    unverifiedRoleId: string | null;
    verifiedRoleId: string | null;
    channelId: string | null;
    adaptive: { strictness: 'low' | 'medium' | 'high' };
    webcheck: { blockVpn: boolean; altAction: 'block' | 'kick' | 'ban' | 'log' };
    stats: { totalVerified: number; totalFailed: number; totalBlocked: number };
  };
  auditLogs: {
    enabled: boolean;
    channelId: string | null;
    logDeletes: boolean;
    logEdits: boolean;
  };
}

export interface Threshold {
  count: number;
  window: number;
}

export interface ProtectionSettings {
  guildId: string;
  antiNuke: {
    enabled: boolean;
    whitelist: string[];
    punishment: 'ban' | 'kick' | 'strip_roles';
    logChannelId: string | null;
    thresholds: Record<string, Threshold>;
  };
  antiSpam: {
    enabled: boolean;
    whitelist: string[];
    exemptRoles: string[];
    exemptChannels: string[];
    punishments: Array<{ infractions: number; type: 'warn' | 'mute' | 'kick' | 'ban'; duration: number | null }>;
    infractionDecayMs: number;
    thresholds: {
      messageRate: Threshold;
      duplicates: Threshold;
      mentionsPerMsg: number;
      emojisPerMsg: number;
      linksPerMsg: number;
      newlinesPerMsg: number;
      charRepeat: number;
      attachments: Threshold;
      inviteLinks: boolean;
    };
    deleteMessages: boolean;
    logChannelId: string | null;
  };
  wordBlacklist: {
    enabled: boolean;
    exemptRoles: string[];
    exemptChannels: string[];
    logChannelId: string | null;
    entries: Array<{
      pattern: string;
      matchType: 'exact' | 'contains' | 'regex';
      severity: 'low' | 'medium' | 'high' | 'critical';
      action: 'delete' | 'warn' | 'mute' | 'kick' | 'ban';
      duration: number | null;
      addedBy: string;
    }>;
  };
}

export interface Infraction {
  caseId: number;
  guildId: string;
  targetId: string;
  targetTag: string;
  moderatorId: string;
  moderatorTag: string;
  type: 'BAN' | 'TEMPBAN' | 'KICK' | 'MUTE' | 'UNMUTE' | 'UNBAN' | 'WARN';
  reason: string;
  duration: number | null;
  expiresAt: string | null;
  active: boolean;
  createdAt: string;
}

export interface TicketItem {
  _id: string;
  guildId: string;
  ticketNumber: number;
  channelId: string;
  userId: string;
  claimedBy: string | null;
  categoryName: string;
  priority: 'low' | 'normal' | 'high' | 'urgent';
  status: 'open' | 'archived' | 'closed';
  topic: string;
  rating: number | null;
  createdAt: string;
}

export interface EconomyUser {
  guildId: string;
  userId: string;
  username?: string;
  wallet: number;
  bank: number;
  dailyStreak: number;
  totalWon: number;
  totalLost: number;
  gamesPlayed: number;
}
