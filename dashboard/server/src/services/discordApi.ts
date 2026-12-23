import { env, isBotTokenConfigured, isOAuthConfigured } from '../config/env';

const DISCORD_API = 'https://discord.com/api/v10';

export interface DiscordUser {
  id: string;
  username: string;
  global_name?: string | null;
  avatar: string | null;
}

export interface DiscordGuildSummary {
  id: string;
  name: string;
  icon: string | null;
  owner: boolean;
  permissions: string;
  botPresent: boolean;
  memberCount?: number;
}

export interface DiscordChannel {
  id: string;
  name: string;
  type: number;
  parent_id?: string | null;
}

export interface DiscordRole {
  id: string;
  name: string;
  color: number;
  position: number;
  managed: boolean;
}

const cache = new Map<string, { data: unknown; expiresAt: number }>();

function getCached<T>(key: string): T | null {
  const hit = cache.get(key);
  if (!hit || Date.now() > hit.expiresAt) {
    cache.delete(key);
    return null;
  }
  return hit.data as T;
}

function setCached(key: string, data: unknown, ttlMs = 30_000): void {
  cache.set(key, { data, expiresAt: Date.now() + ttlMs });
}

export function getOAuthAuthorizeUrl(state: string): string {
  const params = new URLSearchParams({
    client_id: env.discordClientId,
    redirect_uri: env.discordRedirectUri,
    response_type: 'code',
    scope: 'identify guilds',
    state,
  });
  return `https://discord.com/oauth2/authorize?${params.toString()}`;
}

export async function exchangeOAuthCode(code: string): Promise<{
  access_token: string;
  token_type: string;
  expires_in: number;
}> {
  if (!isOAuthConfigured()) {
    throw new Error('Discord OAuth2 credentials are not configured.');
  }
  const body = new URLSearchParams({
    client_id: env.discordClientId,
    client_secret: env.discordClientSecret,
    grant_type: 'authorization_code',
    code,
    redirect_uri: env.discordRedirectUri,
  });

  const res = await fetch(`${DISCORD_API}/oauth2/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Discord OAuth token exchange failed: ${res.status} ${text}`);
  }
  return res.json() as Promise<{ access_token: string; token_type: string; expires_in: number }>;
}

export async function fetchDiscordUser(accessToken: string): Promise<DiscordUser> {
  const res = await fetch(`${DISCORD_API}/users/@me`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) throw new Error(`Failed to fetch Discord user: ${res.status}`);
  return res.json() as Promise<DiscordUser>;
}

export async function fetchUserManageableGuilds(
  accessToken: string
): Promise<DiscordGuildSummary[]> {
  const res = await fetch(`${DISCORD_API}/users/@me/guilds`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) throw new Error(`Failed to fetch user guilds: ${res.status}`);
  const raw = (await res.json()) as Array<{
    id: string;
    name: string;
    icon: string | null;
    owner: boolean;
    permissions: string;
  }>;

  const botGuildIds = await fetchBotGuildIds();
  const ADMINISTRATOR = 0x8n;
  const MANAGE_GUILD = 0x20n;

  return raw
    .filter((g) => {
      if (g.owner) return true;
      const perms = BigInt(g.permissions || '0');
      return (perms & ADMINISTRATOR) === ADMINISTRATOR || (perms & MANAGE_GUILD) === MANAGE_GUILD;
    })
    .map((g) => ({
      ...g,
      botPresent: botGuildIds.has(g.id),
    }));
}

export async function fetchBotGuildIds(): Promise<Set<string>> {
  if (!isBotTokenConfigured()) return new Set();
  const cached = getCached<string[]>('bot_guild_ids');
  if (cached) return new Set(cached);

  const res = await fetch(`${DISCORD_API}/users/@me/guilds?limit=200`, {
    headers: { Authorization: `Bot ${env.discordToken}` },
  });
  if (!res.ok) return new Set();
  const guilds = (await res.json()) as Array<{ id: string }>;
  const ids = guilds.map((g) => g.id);
  setCached('bot_guild_ids', ids, 30_000);
  return new Set(ids);
}

export async function fetchGuildResources(guildId: string): Promise<{
  channels: DiscordChannel[];
  roles: DiscordRole[];
  memberCount: number | null;
}> {
  if (!isBotTokenConfigured()) {
    return { channels: [], roles: [], memberCount: null };
  }

  const cached = getCached<{
    channels: DiscordChannel[];
    roles: DiscordRole[];
    memberCount: number | null;
  }>(`guild_res_${guildId}`);
  if (cached) return cached;

  const headers = { Authorization: `Bot ${env.discordToken}` };
  const [chRes, roleRes, guildRes] = await Promise.all([
    fetch(`${DISCORD_API}/guilds/${guildId}/channels`, { headers }),
    fetch(`${DISCORD_API}/guilds/${guildId}/roles`, { headers }),
    fetch(`${DISCORD_API}/guilds/${guildId}?with_counts=true`, { headers }),
  ]);

  const channels = chRes.ok ? ((await chRes.json()) as DiscordChannel[]) : [];
  const roles = roleRes.ok ? ((await roleRes.json()) as DiscordRole[]) : [];
  const guildData = guildRes.ok
    ? ((await guildRes.json()) as { approximate_member_count?: number })
    : null;

  const result = {
    channels: channels.sort((a, b) => a.name.localeCompare(b.name)),
    roles: roles.filter((r) => r.name !== '@everyone').sort((a, b) => b.position - a.position),
    memberCount: guildData?.approximate_member_count ?? null,
  };

  setCached(`guild_res_${guildId}`, result, 30_000);
  return result;
}

export async function fetchApplicationOwnerIds(): Promise<string[]> {
  if (!isBotTokenConfigured()) return [];
  const cached = getCached<string[]>('app_owner_ids');
  if (cached) return cached;

  try {
    const res = await fetch(`${DISCORD_API}/oauth2/applications/@me`, {
      headers: { Authorization: `Bot ${env.discordToken}` },
    });
    if (!res.ok) return [];
    const app = (await res.json()) as {
      owner?: { id: string };
      team?: { members?: Array<{ user?: { id: string } }> };
    };
    const ids = new Set<string>();
    if (app.owner?.id) ids.add(app.owner.id);
    for (const m of app.team?.members ?? []) {
      if (m.user?.id) ids.add(m.user.id);
    }
    const list = [...ids];
    setCached('app_owner_ids', list, 5 * 60_000);
    return list;
  } catch {
    return [];
  }
}
