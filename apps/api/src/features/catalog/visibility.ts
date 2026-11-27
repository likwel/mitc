/** Qui voit quoi : formations retirées du catalogue, suspendues ou supprimées. */
import type { Tx } from '../../db.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { HttpError, notFound } from '../../lib/errors.js';

/** Proposée au public. */
export const listed = {
  published: true,
  suspendedAt: null,
  deletedAt: null,
} satisfies Prisma.CourseWhereInput;

/**
 * Accès au contenu d'une formation : une formation supprimée n'existe plus ; une formation
 * suspendue ne reste ouverte qu'à son créateur et aux administrateurs.
 */
export async function assertOpen(tx: Tx, courseId: number, userId: number): Promise<void> {
  const course = await tx.course.findUnique({
    where: { id: courseId },
    select: { instructorId: true, suspendedAt: true, deletedAt: true },
  });
  if (!course || course.deletedAt) throw notFound('Formation introuvable.');
  if (!course.suspendedAt || course.instructorId === userId) return;
  const user = await tx.user.findUnique({ where: { id: userId }, select: { role: true } });
  if (user?.role !== 'ADMIN') {
    throw new HttpError(403, 'course_suspended', 'Cette formation est suspendue pour le moment.');
  }
}
