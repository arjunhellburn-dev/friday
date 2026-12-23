import { Router } from 'express';
import crypto from 'crypto';
import { env, isOAuthConfigured } from '../config/env';
import { isDbConnected } from '../db/connection';
import {
  AuthenticatedRequest,
  SESSION_COOKIE,
  isUserDeveloperOrOwner,
  requireAuth,
  signSession,
} from '../middleware/auth';
import {
  exchangeOAuthCode,
  fetchDiscordUser,
  getOAuthAuthorizeUrl,
} from '../services/discordApi';
import { DEMO_USER } from '../services/demoStore';

const router = Router();
const oauthStates = new Set<string>();

router.get('/status', (_req, res) => {
  res.json({
    oauthConfigured: isOAuthConfigured(),
    demoAvailable: env.demoMode || !isOAuthConfigured(),
    dbConnected: isDbConnected(),
  });
});

router.get('/login', (_req, res) => {
  if (!isOAuthConfigured()) {
    res.status(400).json({
      error: 'Discord OAuth2 is not configured. Use Demo Mode or set DISCORD_CLIENT_ID & DISCORD_CLIENT_SECRET.',
    });
    return;
  }
  const state = crypto.randomBytes(16).toString('hex');
  oauthStates.add(state);
  setTimeout(() => oauthStates.delete(state), 10 * 60 * 1000);
  res.redirect(getOAuthAuthorizeUrl(state));
});

router.get('/callback', async (req, res) => {
  const code = String(req.query.code || '');
  const state = String(req.query.state || '');

  if (!code || !state || !oauthStates.has(state)) {
    res.redirect(`${env.clientUrl}/login?error=invalid_oauth_state`);
    return;
  }
  oauthStates.delete(state);

  try {
    const tokenData = await exchangeOAuthCode(code);
    const user = await fetchDiscordUser(tokenData.access_token);
    const isDeveloper = await isUserDeveloperOrOwner(user.id, false);

    const jwtToken = signSession({
      userId: user.id,
      username: user.username,
      globalName: user.global_name ?? user.username,
      avatar: user.avatar,
      accessToken: tokenData.access_token,
      isDemo: false,
      isDeveloper,
    });

    res.cookie(SESSION_COOKIE, jwtToken, {
      httpOnly: true,
      sameSite: 'lax',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });
    res.redirect(`${env.clientUrl}/guilds`);
  } catch (err) {
    console.error('[Auth] OAuth callback error:', err);
    res.redirect(`${env.clientUrl}/login?error=oauth_failed`);
  }
});

router.post('/demo', (_req, res) => {
  if (!env.demoMode && isOAuthConfigured()) {
    res.status(403).json({ error: 'Demo mode is disabled on this server.' });
    return;
  }

  const jwtToken = signSession({
    userId: DEMO_USER.id,
    username: DEMO_USER.username,
    globalName: DEMO_USER.global_name,
    avatar: DEMO_USER.avatar,
    isDemo: true,
    isDeveloper: true,
  });

  res.cookie(SESSION_COOKIE, jwtToken, {
    httpOnly: true,
    sameSite: 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
  res.json({ user: DEMO_USER });
});

router.get('/me', requireAuth, async (req: AuthenticatedRequest, res) => {
  const isDeveloper = await isUserDeveloperOrOwner(
    req.session!.userId,
    req.session!.isDemo
  );
  res.json({
    user: {
      id: req.session!.userId,
      username: req.session!.username,
      global_name: req.session!.globalName ?? req.session!.username,
      avatar: req.session!.avatar,
      isDemo: req.session!.isDemo,
      isDeveloper,
    },
    dbConnected: isDbConnected(),
  });
});

router.post('/logout', (_req, res) => {
  res.clearCookie(SESSION_COOKIE);
  res.json({ ok: true });
});

export default router;
