import {
  BOARD_ERRORS,
  boardOpSchema,
  callDecisionSchema,
  chatSchema,
  cursorSchema,
  frameSchema,
  mediaSchema,
  permissionSchema,
  positionSchema,
  quizChangeSchema,
  quizSubmitSchema,
  signalSchema,
  ticketSchema,
  typingSchema,
  viewSchema,
} from '@formeo/shared';
import { Router, type Request, type Response } from 'express';
import { db } from '../../db.js';
import { conflict, forbidden, HttpError } from '../../lib/errors.js';
import { parse, parseId } from '../../lib/validate.js';
import { requireUser } from '../../middleware/auth.js';
import { completeLesson, submitQuiz } from '../learning/learning.service.js';
import { enrollmentState } from '../learning/progress.js';
import { stateOf } from '../study/study.service.js';
import {
  classroomLesson,
  classroomLessonTitle,
  classroomOutline,
  findCall,
} from './calls.service.js';
import { iceServers } from './ice.js';
import { resumePosition, savePosition } from './position.service.js';
import * as rooms from './rooms.js';
import { issueTicket } from './socket.js';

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
    throw forbidden('Seul l’apprenant peut valider un test.');
  }
  const { courseId, user } = call;
  if (rooms.isMember(courseId, user.id) && !rooms.canControl(courseId, user.id)) throw noControl();
  return call;
}

export function callsRouter() {
  const router = Router();

  router.get('/:id', async (req, res) => {
    const { info } = await callOf(req, res);
    // Les identifiants du relais ne sont donnés qu'aux participants de l'appel.
    res.json({ ...info, iceServers: await iceServers() });
  });

  /** Droit d'entrée du canal en direct (voir socket.ts). */
  router.post('/:id/ticket', async (req, res) => {
    const { user, enrollmentId } = await callOf(req, res);
    const { session } = parse(ticketSchema, req.body ?? {});
    res.json({ ticket: issueTicket(user.id, enrollmentId, session) });
  });

  router.post('/:id/signal', async (req, res) => {
    const { user, courseId } = await inRoom(req, res);
    const { to, message } = parse(signalSchema, req.body);
    // Une personne coupée n'est pas joignable : l'expéditeur réessaiera.
    const delivered = to !== user.id && rooms.isPresent(courseId, to);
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

  // ---------- reprise là où l'on en était ----------
  router.get('/:id/position', async (req, res) => {
    const { user, enrollmentId, learnerId } = await callOf(req, res);
    res.json(await resumePosition(enrollmentId, user.id, learnerId));
  });

  router.put('/:id/position', async (req, res) => {
    const { user, enrollmentId, courseId } = await callOf(req, res);
    const position = parse(positionSchema, req.body);
    await classroomLessonTitle(courseId, position.lessonId);
    await savePosition(enrollmentId, user.id, position);
    res.status(204).end();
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
    await classroomLessonTitle(courseId, change.lessonId);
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

  /**
   * « Terminer » : l'apprenant pour lui-même ; le formateur pour les apprenants présents dans la
   * salle, ou, hors de la salle, pour celui de la séance.
   */
  router.post('/:id/lessons/:lessonId/complete', async (req, res) => {
    const own = (await callOf(req, res)).info.role === 'LEARNER';
    const call = own ? await ownProgress(req, res) : await callOf(req, res);
    const { user, courseId, info, learnerId } = call;
    const lessonId = parseId(req.params.lessonId);
    const present = rooms.isMember(courseId, user.id) ? rooms.learnersIn(courseId) : [];
    const learners = own ? [user.id] : present.length ? present : [learnerId];
    for (const id of learners) await completeLesson(info.courseSlug, lessonId, id);
    if (rooms.isMember(courseId, user.id)) rooms.broadcast(courseId, 'progress');
    // La réponse décrit toujours l'apprenant de cette séance.
    res.json((await enrollmentState(db, learnerId, courseId))!.state);
  });

  // ---------- ardoise : la changer demande la main, comme agir sur la page ----------
  /** L'état complet, pour un écran qui s'est écarté des autres. */
  router.get('/:id/board', async (req, res) => {
    const { courseId } = await inRoom(req, res);
    res.json(rooms.boardOf(courseId));
  });

  router.post('/:id/board', async (req, res) => {
    const { user, courseId } = await controlling(req, res);
    const outcome = rooms.changeBoard(courseId, user.id, parse(boardOpSchema, req.body));
    if (outcome !== 'ok') throw conflict(BOARD_ERRORS[outcome], `board_${outcome}`);
    res.status(204).end();
  });

  router.post('/:id/media', async (req, res) => {
    const { user, courseId } = await inRoom(req, res);
    rooms.setMedia(courseId, user.id, parse(mediaSchema, req.body));
    res.status(204).end();
  });

  /** Discussion en direct : gardée en mémoire le temps de la séance, jamais enregistrée. */
  router.post('/:id/chat', async (req, res) => {
    const { user, courseId } = await inRoom(req, res);
    rooms.chat(courseId, user.id, parse(chatSchema, req.body).text);
    res.status(204).end();
  });

  router.post('/:id/typing', async (req, res) => {
    const { user, courseId } = await inRoom(req, res);
    rooms.setTyping(courseId, user.id, parse(typingSchema, req.body).typing);
    res.status(204).end();
  });

  // ---------- droit d'agir sur la page ----------
  router.post('/:id/permission', async (req, res) => {
    const { user, courseId } = await inRoom(req, res);
    const { lessonId } = parse(permissionSchema, req.body ?? {});
    const wants = lessonId
      ? { lessonId, title: await classroomLessonTitle(courseId, lessonId) }
      : null;
    rooms.requestControl(courseId, user.id, wants);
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
