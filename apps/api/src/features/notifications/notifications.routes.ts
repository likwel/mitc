import { notificationReadSchema } from '@formeo/shared';
import { Router } from 'express';
import { parse } from '../../lib/validate.js';
import { requireUser } from '../../middleware/auth.js';
import { listNotifications, markRead } from './notifications.service.js';

export function notificationsRouter() {
  const router = Router();

  router.get('/', async (_req, res) => {
    res.json(await listNotifications(requireUser(res).id));
  });

  router.post('/read', async (req, res) => {
    const seen = parse(notificationReadSchema, req.body);
    res.json(await markRead(requireUser(res).id, seen));
  });

  return router;
}
