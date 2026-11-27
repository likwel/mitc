import { Router } from 'express';
import { z } from 'zod';
import { parse } from '../../lib/validate.js';
import { requireUser } from '../../middleware/auth.js';
import { listNotifications, markRead } from './notifications.service.js';

export function notificationsRouter() {
  const router = Router();

  router.get('/', async (_req, res) => {
    res.json(await listNotifications(requireUser(res).id));
  });

  router.post('/read', async (req, res) => {
    const { upToId } = parse(z.object({ upToId: z.number().int().positive() }), req.body);
    res.json(await markRead(requireUser(res).id, upToId));
  });

  return router;
}
