import path from 'path';
import dotenv from 'dotenv';

dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

const parseList = (v?: string): string[] =>
  (v ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

export const env = {
  port: Number(process.env.PORT || 4000),
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  sessionSecret: process.env.SESSION_SECRET || 'friday_hud_dev_secret_change_me',
  demoMode: process.env.DEMO_MODE !== 'false',
  mongoUri: process.env.MONGO_URI || '',
  discordClientId: process.env.DISCORD_CLIENT_ID || '',
  discordClientSecret: process.env.DISCORD_CLIENT_SECRET || '',
  discordRedirectUri:
    process.env.DISCORD_REDIRECT_URI || 'http://localhost:4000/api/auth/callback',
  discordToken: process.env.DISCORD_TOKEN || '',
  developerIds: parseList(process.env.DEVELOPER_IDS),
};

export const isOAuthConfigured = (): boolean =>
  Boolean(env.discordClientId && env.discordClientSecret && env.discordRedirectUri);

export const isBotTokenConfigured = (): boolean => Boolean(env.discordToken);
