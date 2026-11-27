import { studyPingSchema, studyStopSchema } from '@formeo/shared';
import { Router } from 'express';
import { parse } from '../../lib/validate.js';
import { requireRole, requireUser } from '../../middleware/auth.js';
import { keepStudying, listLearners, stopStudying, studyState } from './study.service.js';

export function studyRouter() {
  const router = Router();

  router.get('/learn/:slug/session', async (req, res) => {
    res.json(await studyState(requireUser(res).id, String(req.params.slug)));
  });
  router.post('/learn/:slug/session', async (req, res) => {
    const user = requireUser(res);
    const { lessonId } = parse(studyPingSchema, req.body ?? {});
    res.json(await keepStudying(user.id, String(req.params.slug), lessonId));
  });
  router.post('/learn/:slug/session/stop', async (req, res) => {
    const user = requireUser(res);
    const { paused } = parse(studyStopSchema, req.body ?? {});
    res.json(await stopStudying(user.id, String(req.params.slug), paused));
  });

  router.get('/learners', requireRole('INSTRUCTOR', 'ADMIN'), async (_req, res) => {
    res.json(await listLearners(requireUser(res)));
  });

  return router;
}
