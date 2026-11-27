import {
  callDecisionSchema,
  cursorSchema,
  frameSchema,
  quizChangeSchema,
  quizSubmitSchema,
  signalSchema,
  viewSchema,
} from '@formeo/shared';
import { Router, type Request, type Response } from 'express';
import { db } from '../../db.js';
import { conflict, forbidden, HttpError, notFound } from '../../lib/errors.js';
import { parse, parseId } from '../../lib/validate.js';
import { requireUser } from '../../middleware/auth.js';
import { completeLesson, submitQuiz } from '../learning/learning.service.js';
import { stateOf } from '../study/study.service.js';
import {
  classroomHasLesson,
  classroomLesson,
  classroomOutline,
  findCall,
  ring,
} from './calls.service.js';
import * as rooms from './rooms.js';

/** La personne et la formation de l'appel désigné par l'adresse. */
async function callOf(req: Request, res: Response) {
  const user = requireUser(res);
  const enrollmentId = parseId(req.params.id);
  return { user, enrollmentId, ...(await findCall(user, enrollmentId)) };
}

/** … qui doit se trouver dans la salle. */
async function inRoom(req: Request, res: Response) {
  const call = await callOf(req, res);
  if (!rooms.isMember(call.courseId, call.user.id)) {
    throw conflict('Rejoignez d’abord l’appel.', 'not_in_call');
  }
  return call;
}

const noControl = () =>
  new HttpError(403, 'no_control', 'Demandez la main au formateur pour agir sur la page.');

/** … et avoir la main sur la page partagée. */
async function controlling(req: Request, res: Response) {
  const call = await inRoom(req, res);
  if (!rooms.canControl(call.courseId, call.user.id)) throw noControl();
  return call;
}

/** Progression personnelle : réservée à l'apprenant, qui doit avoir la main en salle. */
async function ownProgress(req: Request, res: Response) {
  const call = await callOf(req, res);
  if (call.info.role !== 'LEARNER') {
    throw forbidden('Seul l’apprenant peut valider un test ou terminer une leçon.');
  }
  const { courseId, user } = call;
  if (rooms.isMember(courseId, user.id) && !rooms.canControl(courseId, user.id)) throw noControl();
  return call;
}

export function callsRouter() {
  const router = Router();

  router.get('/:id', async (req, res) => {
    res.json((await callOf(req, res)).info);
  });

  router.get('/:id/events', async (req, res) => {
    // Entrer dans le salon prévient l'autre : refusé depuis un autre site.
    const site = req.get('sec-fetch-site');
    if (site === 'cross-site' || site === 'same-site') {
      throw new HttpError(403, 'cross_site', 'Requête refusée : origine non autorisée.');
    }
    const { user, enrollmentId, courseId, peerId, info } = await callOf(req, res);
    if (!rooms.isMember(courseId, peerId)) await ring(user.id, peerId, enrollmentId);
    if (res.destroyed) return;
    const leave = rooms.join(
      courseId,
      { userId: user.id, name: user.name, role: info.role },
      rooms.openStream(res),
    );
    res.on('close', leave);
  });

  router.post('/:id/signal', async (req, res) => {
    const { user, courseId } = await inRoom(req, res);
    const { to, message } = parse(signalSchema, req.body);
    const delivered = to !== user.id && rooms.isMember(courseId, to);
    if (delivered) rooms.broadcast(courseId, 'signal', { from: user.id, message }, [to]);
    res.json({ delivered });
  });

  router.get('/:id/course', async (req, res) => {
    const { courseId, enrollmentId, info } = await callOf(req, res);
    res.json(await classroomOutline(courseId, enrollmentId, info.role));
  });

  /** Chronomètre de l'apprenant : le formateur affiche le même. */
  router.get('/:id/study', async (req, res) => {
    const { enrollmentId } = await callOf(req, res);
    res.json(await stateOf(db, enrollmentId));
  });

  router.get('/:id/lessons/:lessonId', async (req, res) => {
    const { courseId } = await callOf(req, res);
    res.json(await classroomLesson(courseId, parseId(req.params.lessonId)));
  });

  // ---------- page partagée ----------
  router.post('/:id/view', async (req, res) => {
    const { user, courseId } = await controlling(req, res);
    rooms.setView(courseId, user.id, parse(viewSchema, req.body));
    res.status(204).end();
  });

  router.post('/:id/cursor', async (req, res) => {
    const { user, courseId } = await controlling(req, res);
    rooms.setCursor(courseId, user.id, parse(cursorSchema, req.body));
    res.status(204).end();
  });

  router.post('/:id/frame', async (req, res) => {
    const { user, courseId } = await inRoom(req, res);
    rooms.setFrame(courseId, user.id, parse(frameSchema, req.body).height);
    res.status(204).end();
  });

  router.post('/:id/quiz', async (req, res) => {
    const { courseId } = await controlling(req, res);
    const change = parse(quizChangeSchema, req.body);
    if (!(await classroomHasLesson(courseId, change.lessonId))) {
      throw notFound('Leçon introuvable.');
    }
    rooms.changeQuiz(courseId, change);
    res.status(204).end();
  });

  /** Le test fait en salle de cours compte comme dans le lecteur, visio rejointe ou non. */
  router.post('/:id/lessons/:lessonId/quiz', async (req, res) => {
    const { user, courseId, info } = await ownProgress(req, res);
    const lessonId = parseId(req.params.lessonId);
    const { answers } = parse(quizSubmitSchema, req.body);
    const { state, ...result } = await submitQuiz(info.courseSlug, lessonId, user.id, answers);
    // Seul quelqu'un présent dans la salle montre sa correction.
    if (rooms.isMember(courseId, user.id)) {
      rooms.shareQuiz(courseId, { lessonId, answers, result });
      if (result.passed) rooms.broadcast(courseId, 'progress');
    }
    res.json({ ...result, state });
  });

  router.post('/:id/lessons/:lessonId/complete', async (req, res) => {
    const { user, courseId, info } = await ownProgress(req, res);
    const lessonId = parseId(req.params.lessonId);
    const state = await completeLesson(info.courseSlug, lessonId, user.id);
    if (rooms.isMember(courseId, user.id)) rooms.broadcast(courseId, 'progress');
    res.json(state);
  });

  // ---------- droit d'agir sur la page ----------
  router.post('/:id/permission', async (req, res) => {
    const { user, courseId } = await inRoom(req, res);
    rooms.requestControl(courseId, user.id);
    res.status(204).end();
  });

  router.delete('/:id/permission', async (req, res) => {
    const { user, courseId } = await inRoom(req, res);
    rooms.releaseControl(courseId, user.id);
    res.status(204).end();
  });

  router.post('/:id/participants/:userId', async (req, res) => {
    const { courseId, info } = await inRoom(req, res);
    if (info.role !== 'INSTRUCTOR') throw forbidden('Le formateur seul accorde la main.');
    const target = parseId(req.params.userId);
    const { decision } = parse(callDecisionSchema, req.body);
    const done =
      decision === 'admit'
        ? rooms.admit(courseId, target)
        : decision === 'reject'
          ? rooms.reject(courseId, target)
          : rooms.decide(courseId, target, decision);
    if (done === 'full') throw conflict('La salle est complète.', 'room_full');
    if (!done || done === 'gone') {
      throw conflict('Cette demande n’est plus d’actualité.', 'stale_request');
    }
    res.status(204).end();
  });

  return router;
}
