import { randomBytes } from 'node:crypto';
import type { EnrollmentState } from '@formeo/shared';
import type { Tx } from '../../db.js';

/** État d'avancement d'un inscrit, ou null s'il n'est pas inscrit. */
export async function enrollmentState(
  tx: Tx,
  userId: number,
  courseId: number,
): Promise<{ id: number; createdAt: Date; state: EnrollmentState } | null> {
  const enrollment = await tx.enrollment.findUnique({
    where: { userId_courseId: { userId, courseId } },
    include: {
      progress: { select: { lessonId: true } },
      course: { select: { certificateEnabled: true } },
    },
  });
  if (!enrollment) return null;

  const lessons = await tx.lesson.findMany({
    where: { module: { courseId } },
    orderBy: [
      { module: { position: 'asc' } },
      { moduleId: 'asc' },
      { position: 'asc' },
      { id: 'asc' },
    ],
    select: { id: true },
  });
  return {
    id: enrollment.id,
    createdAt: enrollment.createdAt,
    state: stateFrom(
      enrollment,
      lessons.map((lesson) => lesson.id),
      enrollment.course.certificateEnabled,
    ),
  };
}

/** Avancement calculé à partir des leçons de la formation, dans l'ordre du programme. */
export function stateFrom(
  enrollment: {
    completedAt: Date | null;
    certificateCode: string | null;
    progress: { lessonId: number }[];
  },
  lessonIds: number[],
  certificateEnabled: boolean,
): EnrollmentState {
  const done = new Set(enrollment.progress.map((p) => p.lessonId));
  const completed = lessonIds.filter((id) => done.has(id)).length;
  return {
    completedLessons: completed,
    totalLessons: lessonIds.length,
    percent: lessonIds.length ? Math.floor((completed / lessonIds.length) * 100) : 0,
    completedAt: enrollment.completedAt?.toISOString() ?? null,
    // Masqué si le créateur ne délivre pas (ou plus) de certificat.
    certificateCode: certificateEnabled ? enrollment.certificateCode : null,
    nextLessonId: lessonIds.find((id) => !done.has(id)) ?? lessonIds[0] ?? null,
  };
}

/** Verrou de ligne : deux leçons terminées en même temps ne doivent pas s'ignorer. */
export async function lockEnrollment(tx: Tx, enrollmentId: number): Promise<void> {
  await tx.$queryRaw`SELECT id FROM enrollments WHERE id = ${enrollmentId} FOR UPDATE`;
}

const newCertificateCode = () => randomBytes(8).toString('hex').toUpperCase();

/**
 * Termine l'inscription quand toutes les leçons sont faites, et délivre le certificat si la
 * formation en prévoit un. Un certificat délivré reste acquis.
 */
export async function syncCompletion(tx: Tx, enrollmentId: number): Promise<void> {
  const enrollment = await tx.enrollment.findUniqueOrThrow({
    where: { id: enrollmentId },
    select: {
      completedAt: true,
      courseId: true,
      course: { select: { certificateEnabled: true } },
    },
  });
  if (enrollment.completedAt) return;

  // L'une après l'autre : une transaction n'a qu'une connexion.
  const total = await tx.lesson.count({ where: { module: { courseId: enrollment.courseId } } });
  const done = await tx.lessonProgress.count({ where: { enrollmentId } });
  if (total === 0 || done < total) return;

  await tx.enrollment.update({
    where: { id: enrollmentId },
    data: {
      completedAt: new Date(),
      certificateCode: enrollment.course.certificateEnabled ? newCertificateCode() : null,
    },
  });
}

/** Le certificat vient d'être activé : ceux qui ont déjà terminé le reçoivent. */
export async function issueMissingCertificates(tx: Tx, courseId: number): Promise<void> {
  const waiting = await tx.enrollment.findMany({
    where: { courseId, completedAt: { not: null }, certificateCode: null },
    select: { id: true },
  });
  for (const { id } of waiting) {
    await tx.enrollment.update({ where: { id }, data: { certificateCode: newCertificateCode() } });
  }
}
