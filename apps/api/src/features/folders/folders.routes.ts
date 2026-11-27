import { folderSchema, invitationSchema } from '@formeo/shared';
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { config } from '../../config.js';
import { parse, parseId } from '../../lib/validate.js';
import { currentUser, requireUser } from '../../middleware/auth.js';
import * as folders from './folders.service.js';
import {
  acceptInvitation,
  invite,
  previewInvitation,
  revokeInvitation,
} from './invitations.service.js';

export function foldersRouter() {
  const router = Router();

  router.use((_req, res, next) => {
    requireUser(res);
    next();
  });

  /** Les invitations envoient des e-mails : leur nombre est limité par compte. */
  const invitationLimit = rateLimit({
    windowMs: 60 * 60 * 1000,
    limit: 30,
    keyGenerator: (_req, res) => String(requireUser(res).id),
    skip: () => config.isTest,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: {
      error: { code: 'rate_limited', message: 'Trop d’invitations. Réessayez dans une heure.' },
    },
  });

  router.get('/', async (_req, res) => {
    res.json(await folders.listFolders(requireUser(res).id));
  });
  router.post('/', async (req, res) => {
    const { name } = parse(folderSchema, req.body);
    res.status(201).json(await folders.createFolder(requireUser(res), name));
  });
  router.get('/:id', async (req, res) => {
    res.json(await folders.getFolder(requireUser(res).id, parseId(req.params.id)));
  });
  router.patch('/:id', async (req, res) => {
    const { name } = parse(folderSchema, req.body);
    res.json(await folders.renameFolder(requireUser(res).id, parseId(req.params.id), name));
  });
  router.delete('/:id', async (req, res) => {
    await folders.deleteFolder(requireUser(res).id, parseId(req.params.id));
    res.status(204).end();
  });

  router.put('/:id/courses/:courseId', async (req, res) => {
    const id = parseId(req.params.id);
    const courseId = parseId(req.params.courseId);
    res.json(await folders.addCourse(requireUser(res).id, id, courseId));
  });
  router.delete('/:id/courses/:courseId', async (req, res) => {
    const id = parseId(req.params.id);
    const courseId = parseId(req.params.courseId);
    res.json(await folders.removeCourse(requireUser(res).id, id, courseId));
  });

  router.post('/:id/invitations', invitationLimit, async (req, res) => {
    const { email } = parse(invitationSchema, req.body);
    const id = parseId(req.params.id);
    res.status(201).json(await invite(requireUser(res), id, email));
  });
  router.delete('/:id/invitations/:invitationId', async (req, res) => {
    const id = parseId(req.params.id);
    const invitationId = parseId(req.params.invitationId);
    res.json(await revokeInvitation(requireUser(res).id, id, invitationId));
  });
  router.post('/:id/leave', async (req, res) => {
    await folders.leaveFolder(requireUser(res).id, parseId(req.params.id));
    res.status(204).end();
  });

  return router;
}

export function invitationsRouter() {
  const router = Router();

  router.get('/:token', async (req, res) => {
    res.json(await previewInvitation(String(req.params.token), currentUser(res)));
  });
  router.post('/:token/accept', async (req, res) => {
    res.json(await acceptInvitation(String(req.params.token), requireUser(res)));
  });

  return router;
}
