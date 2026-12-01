import { loginSchema, registerSchema } from '@formeo/shared';
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { config } from '../../config.js';
import { parse } from '../../lib/validate.js';
import { closeSession, currentUser, openSession } from '../../middleware/auth.js';
import { authenticate, register } from './auth.service.js';

export function authRouter() {
  const router = Router();

  const limiter = (limit: number, skipSuccessfulRequests: boolean) =>
    rateLimit({
      windowMs: 15 * 60 * 1000,
      limit,
      skipSuccessfulRequests,
      skip: () => config.isTest,
      standardHeaders: 'draft-8',
      legacyHeaders: false,
      message: {
        error: { code: 'rate_limited', message: 'Trop de tentatives. Réessayez dans 15 minutes.' },
      },
    });

  router.post('/register', limiter(20, false), async (req, res) => {
    const user = await register(parse(registerSchema, req.body));
    openSession(res, user.id);
    res.status(201).json({ user });
  });

  router.post('/login', limiter(10, true), async (req, res) => {
    const { user, sessionVersion } = await authenticate(parse(loginSchema, req.body));
    openSession(res, user.id, sessionVersion);
    res.json({ user });
  });

  router.post('/logout', (_req, res) => {
    closeSession(res);
    res.status(204).end();
  });

  router.get('/me', (_req, res) => {
    res.json({ user: currentUser(res) });
  });

  return router;
}
