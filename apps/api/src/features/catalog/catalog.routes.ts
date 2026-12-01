import { courseQuerySchema, reviewSchema } from '@formeo/shared';
import { Router } from 'express';
import { parse } from '../../lib/validate.js';
import { currentUser, requireLearner } from '../../middleware/auth.js';
import { enroll, getCourse, listCategories, listCourses, saveReview } from './catalog.service.js';

export function catalogRouter() {
  const router = Router();

  router.get('/categories', async (_req, res) => {
    res.json({ items: await listCategories() });
  });

  router.get('/courses', async (req, res) => {
    res.json(await listCourses(parse(courseQuerySchema, req.query)));
  });

  router.get('/courses/:slug', async (req, res) => {
    res.json(await getCourse(String(req.params.slug), currentUser(res)));
  });

  router.post('/courses/:slug/enroll', async (req, res) => {
    const user = requireLearner(res);
    const { created } = await enroll(String(req.params.slug), user.id);
    res.status(created ? 201 : 200).json(await getCourse(String(req.params.slug), user));
  });

  router.put('/courses/:slug/review', async (req, res) => {
    const user = requireLearner(res);
    await saveReview(String(req.params.slug), user.id, parse(reviewSchema, req.body));
    res.json(await getCourse(String(req.params.slug), user));
  });

  return router;
}
