import { enrollmentQuerySchema, quizSubmitSchema } from '@formeo/shared';
import { Router } from 'express';
import { parse, parseId } from '../../lib/validate.js';
import { requireLearner } from '../../middleware/auth.js';
import {
  certificate,
  completeLesson,
  learnOutline,
  lessonContent,
  myEnrollments,
  submitQuiz,
} from './learning.service.js';

export function learningRouter() {
  const router = Router();

  router.get('/me/enrollments', async (req, res) => {
    const user = requireLearner(res);
    res.json(await myEnrollments(user.id, parse(enrollmentQuerySchema, req.query)));
  });

  router.get('/learn/:slug', async (req, res) => {
    res.json(await learnOutline(String(req.params.slug), requireLearner(res).id));
  });

  router.get('/learn/:slug/lessons/:lessonId', async (req, res) => {
    const user = requireLearner(res);
    res.json(await lessonContent(String(req.params.slug), parseId(req.params.lessonId), user.id));
  });

  router.post('/learn/:slug/lessons/:lessonId/complete', async (req, res) => {
    const user = requireLearner(res);
    res.json(await completeLesson(String(req.params.slug), parseId(req.params.lessonId), user.id));
  });

  router.post('/learn/:slug/lessons/:lessonId/quiz', async (req, res) => {
    const user = requireLearner(res);
    const { answers } = parse(quizSubmitSchema, req.body);
    res.json(
      await submitQuiz(String(req.params.slug), parseId(req.params.lessonId), user.id, answers),
    );
  });

  router.get('/certificates/:code', async (req, res) => {
    res.json(await certificate(String(req.params.code)));
  });

  return router;
}
