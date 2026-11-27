import { z } from 'zod';
import { HttpError, notFound } from './errors.js';

/** Valide une entrée avec un schéma Zod, ou répond 400 avec le détail par champ. */
export function parse<S extends z.ZodType>(schema: S, input: unknown): z.output<S> {
  const result = schema.safeParse(input);
  if (result.success) return result.data;

  const fields: Record<string, string> = {};
  for (const issue of result.error.issues) {
    fields[issue.path.join('.')] ??= issue.message;
  }
  const first = Object.values(fields)[0] ?? 'Données invalides.';
  throw new HttpError(400, 'validation_error', first, fields);
}

const id = z.coerce.number().int().positive().max(2_147_483_647);

/** Identifiant pris dans l'URL : tout ce qui n'est pas un entier positif donne 404. */
export function parseId(value: unknown): number {
  const result = id.safeParse(value);
  if (!result.success) throw notFound();
  return result.data;
}
