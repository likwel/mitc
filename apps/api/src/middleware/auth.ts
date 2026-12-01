import type { Role, User } from '@formeo/shared';
import type { CookieOptions, Request, RequestHandler, Response } from 'express';
import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { db } from '../db.js';
import { avatarUrl } from '../lib/avatar.js';
import { forbidden, learnersOnly, unauthorized } from '../lib/errors.js';

export const SESSION_COOKIE = 'formeo_session';
const SESSION_SECONDS = 7 * 24 * 3600;

const cookieOptions: CookieOptions = {
  httpOnly: true,
  sameSite: 'lax',
  secure: config.cookieSecure,
  path: '/',
};

/** « version » : un changement de mot de passe invalide les connexions précédentes. */
export function openSession(res: Response, userId: number, version = 0): void {
  const token = jwt.sign({ v: version }, config.jwtSecret, {
    algorithm: 'HS256',
    subject: String(userId),
    expiresIn: SESSION_SECONDS,
  });
  res.cookie(SESSION_COOKIE, token, { ...cookieOptions, maxAge: SESSION_SECONDS * 1000 });
}

export function closeSession(res: Response): void {
  res.clearCookie(SESSION_COOKIE, cookieOptions);
}

export const publicUserSelect = {
  id: true,
  email: true,
  name: true,
  headline: true,
  role: true,
  avatarKey: true,
} as const;

/** La personne telle que l'interface la reçoit : la clé de la photo devient son adresse. */
export function toUser<T extends { avatarKey: string | null }>({ avatarKey, ...user }: T) {
  return { ...user, avatarUrl: avatarUrl(avatarKey) };
}

function readSession(req: Request): { id: number; version: number } | null {
  const token: unknown = req.cookies?.[SESSION_COOKIE];
  if (typeof token !== 'string') return null;
  try {
    const payload = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] });
    if (typeof payload !== 'object') return null;
    const id = Number(payload.sub);
    // Les jetons émis avant les versions valent 0.
    return Number.isInteger(id) ? { id, version: Number(payload.v ?? 0) } : null;
  } catch {
    return null;
  }
}

/**
 * Recharge l'utilisateur à chaque requête : un changement de rôle ou une suppression
 * prend effet immédiatement, sans attendre l'expiration du jeton.
 */
export const loadUser: RequestHandler = async (req, res, next) => {
  const session = readSession(req);
  if (session) {
    const record = await db.user.findUnique({
      where: { id: session.id },
      select: { ...publicUserSelect, sessionVersion: true },
    });
    if (record && record.sessionVersion === session.version) {
      const { sessionVersion: _, ...user } = record;
      res.locals.user = toUser(user);
    }
  }
  next();
};

export function currentUser(res: Response): User | null {
  return (res.locals.user as User | undefined) ?? null;
}

export function requireUser(res: Response): User {
  const user = currentUser(res);
  if (!user) throw unauthorized();
  return user;
}

/** Suivre une formation est réservé aux comptes apprenants. */
export function requireLearner(res: Response): User {
  const user = requireUser(res);
  if (user.role !== 'STUDENT') throw learnersOnly();
  return user;
}

export function requireRole(...roles: Role[]): RequestHandler {
  return (_req, res, next) => {
    if (!roles.includes(requireUser(res).role)) throw forbidden();
    next();
  };
}
