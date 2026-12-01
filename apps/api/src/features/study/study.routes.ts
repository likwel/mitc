import { studyPingSchema, studyStopSchema } from '@formeo/shared';
import { Router } from 'express';
import { parse, parseId } from '../../lib/validate.js';
import { requireLearner, requireRole, requireUser } from '../../middleware/auth.js';
import {
  keepStudying,
  learnerTiming,
  listLearners,
  ownTiming,
  stopStudying,
  studyState,
} from './study.service.js';

export function studyRouter() {
  const router = Router();

  router.get('/learn/:slug/session', async (req, res) => {
    res.json(await studyState(requireLearner(res).id, String(req.params.slug)));
  });
  router.post('/learn/:slug/session', async (req, res) => {
    const user = requireLearner(res);
    const { lessonId, resume } = parse(studyPingSchema, req.body ?? {});
    res.json(await keepStudying(user.id, String(req.params.slug), lessonId, resume));
  });
  router.post('/learn/:slug/session/stop', async (req, res) => {
    const user = requireLearner(res);
    const { paused } = parse(studyStopSchema, req.body ?? {});
    res.json(await stopStudying(user.id, String(req.params.slug), paused));
  });

  router.get('/learn/:slug/timing', async (req, res) => {
    res.json(await ownTiming(requireLearner(res).id, String(req.params.slug)));
  });

  const teaching = requireRole('INSTRUCTOR', 'ADMIN');
  router.get('/learners', teaching, async (_req, res) => {
    res.json(await listLearners(requireUser(res)));
  });
  router.get('/learners/:id/timing', teaching, async (req, res) => {
    res.json(await learnerTiming(requireUser(res), parseId(req.params.id)));
  });

  return router;
}
