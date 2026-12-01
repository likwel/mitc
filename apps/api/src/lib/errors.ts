import { LEARNERS_ONLY_MESSAGE } from '@formeo/shared';

export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly fields?: Record<string, string>,
  ) {
    super(message);
  }
}

export const unauthorized = (message = 'Connectez-vous pour continuer.') =>
  new HttpError(401, 'unauthorized', message);

export const forbidden = (message = 'Vous n’avez pas accès à cette page.') =>
  new HttpError(403, 'forbidden', message);

export const learnersOnly = () => new HttpError(403, 'learners_only', LEARNERS_ONLY_MESSAGE);

export const notFound = (message = 'Ressource introuvable.') =>
  new HttpError(404, 'not_found', message);

export const conflict = (message: string, code = 'conflict') => new HttpError(409, code, message);
