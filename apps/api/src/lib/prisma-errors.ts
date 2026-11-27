import { Prisma } from '../generated/prisma/client.js';

/** Contrainte d'unicité violée (P2002). */
export function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}
