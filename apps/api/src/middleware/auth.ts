import type { Role, User } from '@formeo/shared';
import type { CookieOptions, Request, RequestHandler, Response } from 'express';
import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { db } from '../db.js';
import { forbidden, unauthorized } from '../lib/errors.js';

export const SESSION_COOKIE = 'formeo_session';
const SESSION_SECONDS = 7 * 24 * 3600;

const cookieOptions: CookieOptions = {
  httpOnly: true,
  sameSite: 'lax',
  secure: config.cookieSecure,
  path: '/',
};

export function openSession(res: Response, userId: number): void {
  const token = jwt.sign({}, config.jwtSecret, {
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
} as const;

function readUserId(req: Request): number | null {
  const token: unknown = req.cookies?.[SESSION_COOKIE];
  if (typeof token !== 'string') return null;
  try {
    const payload = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] });
    const id = Number(typeof payload === 'object' ? payload.sub : NaN);
    return Number.isInteger(id) ? id : null;
  } catch {
    return null;
  }
}

/**
 * Recharge l'utilisateur à chaque requête : un changement de rôle ou une suppression
 * prend effet immédiatement, sans attendre l'expiration du jeton.
 */
export const loadUser: RequestHandler = async (req, res, next) => {
  const id = readUserId(req);
  if (id !== null) {
    const user = await db.user.findUnique({ where: { id }, select: publicUserSelect });
    if (user) res.locals.user = user;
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

export function requireRole(...roles: Role[]): RequestHandler {
  return (_req, res, next) => {
    if (!roles.includes(requireUser(res).role)) throw forbidden();
    next();
  };
}
