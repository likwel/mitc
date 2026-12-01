import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import cookieParser from 'cookie-parser';
import express from 'express';
import helmet from 'helmet';
import { config } from './config.js';
import { db } from './db.js';
import { adminRouter } from './features/admin/admin.routes.js';
import { authRouter } from './features/auth/auth.routes.js';
import { callsRouter } from './features/calls/calls.routes.js';
import { catalogRouter } from './features/catalog/catalog.routes.js';
import { exportRouter } from './features/export/export.routes.js';
import { foldersRouter, invitationsRouter } from './features/folders/folders.routes.js';
import { learningRouter } from './features/learning/learning.routes.js';
import { notesRouter } from './features/notes/notes.routes.js';
import { notificationsRouter } from './features/notifications/notifications.routes.js';
import { paymentsRouter } from './features/payments/payments.routes.js';
import { profileRouter } from './features/profile/profile.routes.js';
import { studioRouter } from './features/studio/studio.routes.js';
import { studyRouter } from './features/study/study.routes.js';
import { timesheetRouter } from './features/timesheet/timesheet.routes.js';
import { loadUser } from './middleware/auth.js';
import { errorHandler, unknownRoute } from './middleware/error.js';
import { rejectCrossSite } from './middleware/security.js';

export function createApp() {
  const app = express();
  app.set('trust proxy', config.trustProxy);

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          'frame-src': ['https://www.youtube-nocookie.com', 'https://player.vimeo.com'],
          'media-src': ["'self'", 'https:'],
          // Laisse « npm start » fonctionner en HTTP ; le HTTPS se règle sur le mandataire.
          'upgrade-insecure-requests': null,
        },
      },
      // YouTube refuse la lecture sans en-tête Referer.
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    }),
  );

  const api = express.Router();
  api.use(rejectCrossSite);
  api.use(express.json({ limit: '300kb' }));
  api.use(cookieParser());
  api.use(loadUser);
  api.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  api.get('/health', async (_req, res) => {
    await db.$queryRaw`SELECT 1`;
    res.json({ status: 'ok' });
  });
  api.use('/auth', authRouter());
  api.use(catalogRouter());
  api.use(learningRouter());
  api.use(exportRouter());
  api.use('/studio', studioRouter());
  api.use('/timesheet', timesheetRouter());
  api.use(studyRouter());
  api.use(paymentsRouter());
  api.use(notesRouter());
  api.use(profileRouter());
  api.use('/notifications', notificationsRouter());
  api.use('/calls', callsRouter());
  api.use('/admin', adminRouter());
  api.use('/folders', foldersRouter());
  api.use('/invitations', invitationsRouter());
  api.use(unknownRoute);

  app.use('/api', api);

  const webDist = fileURLToPath(new URL('../../web/dist', import.meta.url));
  if (config.isProduction && existsSync(webDist)) {
    app.use(express.static(webDist));
    app.get('/{*path}', (_req, res) => res.sendFile('index.html', { root: webDist }));
  }

  app.use(errorHandler);
  return app;
}
