import type { ApiErrorBody } from '@formeo/shared';
import type { ErrorRequestHandler, RequestHandler } from 'express';
import { HttpError, notFound } from '../lib/errors.js';

export const unknownRoute: RequestHandler = () => {
  throw notFound('Route inconnue.');
};

export const errorHandler: ErrorRequestHandler = (error, _req, res, next) => {
  if (res.headersSent) return next(error);

  if (error instanceof HttpError) {
    const body: ApiErrorBody = {
      error: { code: error.code, message: error.message, fields: error.fields },
    };
    return res.status(error.status).json(body);
  }

  // Erreurs du lecteur de corps d'Express (JSON mal formé, corps trop gros).
  const status: unknown = (error as { status?: unknown }).status;
  if (typeof status === 'number' && status >= 400 && status < 500) {
    return res
      .status(status)
      .json({ error: { code: 'bad_request', message: 'Requête invalide.' } });
  }

  console.error(error);
  res
    .status(500)
    .json({ error: { code: 'internal_error', message: 'Une erreur inattendue est survenue.' } });
};
