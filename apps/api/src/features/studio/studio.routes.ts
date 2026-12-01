import {
  courseCreateSchema,
  courseUpdateSchema,
  lessonSchema,
  moduleSchema,
  moveSchema,
  priceDisplaySchema,
} from '@formeo/shared';
import { Router } from 'express';
import { parse, parseId } from '../../lib/validate.js';
import { requireRole, requireUser } from '../../middleware/auth.js';
import { broadcast } from '../calls/rooms.js';
import * as studio from './studio.service.js';

/** Une salle de cours ouverte affiche aussitôt la leçon corrigée. */
const refreshRoom = (courseId: number, lessonId: number) =>
  broadcast(courseId, 'content', { lessonId });

export function studioRouter() {
  const router = Router();
  router.use(requireRole('INSTRUCTOR', 'ADMIN'));

  router.get('/courses', async (req, res) => {
    const trash = req.query.trash === '1';
    res.json({ items: await studio.listOwnCourses(requireUser(res), trash) });
  });
  router.post('/courses', async (req, res) => {
    const input = parse(courseCreateSchema, req.body);
    res.status(201).json(await studio.createCourse(requireUser(res), input));
  });
  router.get('/courses/:id', async (req, res) => {
    res.json(await studio.getOwnCourse(requireUser(res), parseId(req.params.id)));
  });
  router.patch('/courses/:id', async (req, res) => {
    const id = parseId(req.params.id);
    const input = parse(courseUpdateSchema, req.body);
    res.json(await studio.updateCourse(requireUser(res), id, input));
  });
  router.delete('/courses/:id', async (req, res) => {
    await studio.deleteCourse(requireUser(res), parseId(req.params.id));
    res.status(204).end();
  });
  router.post('/courses/:id/suspend', async (req, res) => {
    res.json(await studio.suspendCourse(requireUser(res), parseId(req.params.id)));
  });
  router.post('/courses/:id/reactivate', async (req, res) => {
    res.json(await studio.reactivateCourse(requireUser(res), parseId(req.params.id)));
  });
  router.post('/courses/:id/restore', async (req, res) => {
    await studio.restoreCourse(requireUser(res), parseId(req.params.id));
    res.status(204).end();
  });
  router.delete('/courses/:id/permanent', async (req, res) => {
    await studio.destroyCourse(requireUser(res), parseId(req.params.id));
    res.status(204).end();
  });

  router.post('/courses/:id/modules', async (req, res) => {
    const id = parseId(req.params.id);
    const input = parse(moduleSchema, req.body);
    res.status(201).json(await studio.createModule(requireUser(res), id, input));
  });
  router.patch('/modules/:id', async (req, res) => {
    const id = parseId(req.params.id);
    const input = parse(moduleSchema, req.body);
    res.json(await studio.updateModule(requireUser(res), id, input));
  });
  router.delete('/modules/:id', async (req, res) => {
    res.json(await studio.deleteModule(requireUser(res), parseId(req.params.id)));
  });
  router.post('/modules/:id/move', async (req, res) => {
    const id = parseId(req.params.id);
    const { direction } = parse(moveSchema, req.body);
    res.json(await studio.moveModule(requireUser(res), id, direction));
  });

  router.post('/modules/:id/lessons', async (req, res) => {
    const id = parseId(req.params.id);
    const input = parse(lessonSchema, req.body);
    const lesson = await studio.createLesson(requireUser(res), id, input);
    refreshRoom(lesson.courseId, lesson.id);
    res.status(201).json(lesson);
  });
  router.get('/lessons/:id', async (req, res) => {
    res.json(await studio.getLesson(requireUser(res), parseId(req.params.id)));
  });
  router.put('/lessons/:id', async (req, res) => {
    const id = parseId(req.params.id);
    const input = parse(lessonSchema, req.body);
    const lesson = await studio.updateLesson(requireUser(res), id, input);
    refreshRoom(lesson.courseId, lesson.id);
    res.json(lesson);
  });
  router.delete('/lessons/:id', async (req, res) => {
    res.json(await studio.deleteLesson(requireUser(res), parseId(req.params.id)));
  });
  router.post('/lessons/:id/move', async (req, res) => {
    const id = parseId(req.params.id);
    const { direction } = parse(moveSchema, req.body);
    res.json(await studio.moveLesson(requireUser(res), id, direction));
  });

  router.post('/price-display', async (req, res) => {
    const { show } = parse(priceDisplaySchema, req.body);
    await studio.setPriceDisplay(requireUser(res), show);
    res.status(204).end();
  });

  return router;
}
