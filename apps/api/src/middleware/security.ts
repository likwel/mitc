import type { RequestHandler } from 'express';
import { HttpError } from '../lib/errors.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Protection CSRF : le navigateur indique d'où vient la requête. Une écriture déclenchée
 * par un autre site (ou un autre port de localhost, « same-site ») est refusée.
 * Complète le cookie SameSite=Lax.
 */
export const rejectCrossSite: RequestHandler = (req, _res, next) => {
  const site = req.get('sec-fetch-site');
  if (!SAFE_METHODS.has(req.method) && (site === 'cross-site' || site === 'same-site')) {
    throw new HttpError(403, 'cross_site', 'Requête refusée : origine non autorisée.');
  }
  next();
};
