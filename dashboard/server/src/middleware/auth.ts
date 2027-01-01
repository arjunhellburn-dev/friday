import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { isDbConnected } from '../db/connection';
import { BotConfig } from '../models/BotConfig';
import { demoBotConfig, DEMO_USER } from '../services/demoStore';
import { fetchApplicationOwnerIds } from '../services/discordApi';

export interface SessionPayload {
  userId: string;
  username: string;
  globalName?: string | null;
  avatar: string | null;
  accessToken?: string;
  isDemo: boolean;
  isDeveloper: boolean;
}

export interface AuthenticatedRequest extends Request {
  session?: SessionPayload;
}

export const SESSION_COOKIE = 'friday_session';

export function signSession(payload: SessionPayload): string {
  return jwt.sign(payload, env.sessionSecret, { expiresIn: '7d' });
}

export async function isUserDeveloperOrOwner(
  userId: string,
  isDemo = false
): Promise<boolean> {
  if (isDemo) return true;
  if (env.developerIds.includes(userId)) return true;

  const ownerIds = await fetchApplicationOwnerIds();
  if (ownerIds.includes(userId)) return true;

  if (isDbConnected()) {
    const cfg = (await BotConfig.findOne({ key: 'global' }).lean()) as {
      developerIds?: string[];
    } | null;
    if (cfg?.developerIds?.includes(userId)) return true;
  } else if (demoBotConfig.developerIds.includes(userId)) {
    return true;
  }

  return false;
}

export function requireAuth(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
): void {
  const token = req.cookies?.[SESSION_COOKIE];
  if (token) {
    try {
      const decoded = jwt.verify(token, env.sessionSecret) as SessionPayload;
      req.session = decoded;
      next();
      return;
    } catch {
      // Fall through to default local session
    }
  }

  req.session = {
    userId: DEMO_USER.id,
    username: DEMO_USER.username,
    globalName: DEMO_USER.global_name,
    avatar: DEMO_USER.avatar,
    isDemo: true,
    isDeveloper: true,
  };
  next();
}

export async function requireDeveloper(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  if (!req.session) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }
  const isDev =
    req.session.isDeveloper ||
    (await isUserDeveloperOrOwner(req.session.userId, req.session.isDemo));
  if (!isDev) {
    res.status(403).json({ error: 'Forbidden: Developer or Owner access required' });
    return;
  }
  next();
}
