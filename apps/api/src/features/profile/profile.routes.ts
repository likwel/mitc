import { avatarSchema, passwordChangeSchema, profileSchema } from '@formeo/shared';
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { config } from '../../config.js';
import { parse, parseId } from '../../lib/validate.js';
import { currentUser, openSession, requireUser } from '../../middleware/auth.js';
import {
  changePassword,
  readAvatar,
  removeAvatar,
  saveAvatar,
  updateProfile,
} from './profile.service.js';
import { publicProfile } from './public-profile.service.js';

export function profileRouter() {
  const router = Router();

  /** Un mot de passe actuel ne se devine pas à force d'essais. */
  const guard = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    skipSuccessfulRequests: true,
    skip: () => config.isTest,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: {
      error: { code: 'rate_limited', message: 'Trop de tentatives. Réessayez dans 15 minutes.' },
    },
  });

  router.patch('/me/profile', guard, async (req, res) => {
    const user = requireUser(res);
    res.json({ user: await updateProfile(user, parse(profileSchema, req.body)) });
  });

  router.put('/me/password', guard, async (req, res) => {
    const user = requireUser(res);
    const version = await changePassword(user, parse(passwordChangeSchema, req.body));
    // Cette connexion-ci reste ouverte.
    openSession(res, user.id, version);
    res.status(204).end();
  });

  router.put('/me/avatar', async (req, res) => {
    const user = requireUser(res);
    const { image } = parse(avatarSchema, req.body);
    res.json({ user: await saveAvatar(user.id, image) });
  });

  router.delete('/me/avatar', async (_req, res) => {
    res.json({ user: await removeAvatar(requireUser(res).id) });
  });

  /** Le profil d'une personne, tel que celle qui le demande a le droit de le voir. */
  router.get('/users/:id/profile', async (req, res) => {
    res.json(await publicProfile(currentUser(res), parseId(req.params.id)));
  });

  router.get('/avatars/:key', async (req, res) => {
    const avatar = await readAvatar(String(req.params.key));
    res
      .set('Cache-Control', 'public, max-age=31536000, immutable')
      .type(avatar.type)
      .send(Buffer.from(avatar.data));
  });

  return router;
}
