/**
 * Dernier endroit travaillé : la salle de cours s'y rouvre, même après une coupure ou depuis un
 * autre appareil. Chacun a le sien ; le formateur reprend au plus récent entre le sien et celui
 * de l'apprenant, qui n'est jamais déplacé par les lectures du formateur.
 */
import type { PositionInput, WorkPosition } from '@formeo/shared';
import { db } from '../../db.js';

export async function resumePosition(
  enrollmentId: number,
  viewerId: number,
  learnerId: number,
): Promise<WorkPosition> {
  const saved = await db.workPosition.findFirst({
    where: { enrollmentId, userId: { in: [viewerId, learnerId] } },
    orderBy: { updatedAt: 'desc' },
    select: { lessonId: true, ratio: true },
  });
  if (saved) return { position: saved };
  // Formation suivie avant que l'endroit soit retenu : la dernière leçon chronométrée.
  const step = await db.studyStep.findFirst({
    where: { session: { enrollmentId }, lessonId: { not: null } },
    orderBy: [{ endedAt: 'desc' }, { id: 'desc' }],
    select: { lessonId: true },
  });
  return { position: step ? { lessonId: step.lessonId!, ratio: 0 } : null };
}

/** Sans hauteur, celle déjà retenue sur la même leçon est gardée. */
export async function savePosition(
  enrollmentId: number,
  userId: number,
  { lessonId, ratio }: PositionInput,
) {
  const key = { enrollmentId_userId: { enrollmentId, userId } };
  const previous = await db.workPosition.findUnique({ where: key });
  const kept = previous?.lessonId === lessonId ? previous.ratio : 0;
  const data = { lessonId, ratio: ratio ?? kept, updatedAt: new Date() };
  await db.workPosition.upsert({
    where: key,
    create: { enrollmentId, userId, ...data },
    update: data,
  });
}
