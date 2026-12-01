import type { NotificationList, NotificationType } from '@formeo/shared';
import { db, type Tx } from '../../db.js';
import { runningSession } from '../study/session.js';

/** Prévient une personne ; ne fait rien si elle est elle-même à l'origine de l'évènement. */
export async function notify(
  tx: Tx,
  data: { userId: number; actorId: number; enrollmentId: number; type: NotificationType },
) {
  if (data.userId === data.actorId) return;
  await tx.notification.create({ data });
}

export async function listNotifications(userId: number): Promise<NotificationList> {
  const [records, unread] = await Promise.all([
    db.notification.findMany({
      where: { userId },
      orderBy: { id: 'desc' },
      take: 20,
      include: {
        actor: { select: { name: true } },
        enrollment: {
          select: {
            userId: true,
            course: { select: { title: true, slug: true } },
            studySessions: { where: { endedAt: null } },
          },
        },
      },
    }),
    db.notification.count({ where: { userId, readAt: null } }),
  ]);
  const now = new Date();
  return {
    unread,
    serverNow: now.toISOString(),
    items: records.map((record) => ({
      id: record.id,
      type: record.type,
      actorName: record.actor.name,
      courseTitle: record.enrollment.course.title,
      courseSlug: record.enrollment.course.slug,
      enrollmentId: record.enrollmentId,
      asLearner: record.enrollment.userId === userId,
      sessionStartedAt:
        runningSession(record.enrollment.studySessions, now)?.startedAt.toISOString() ?? null,
      read: !!record.readAt,
      createdAt: record.createdAt.toISOString(),
    })),
  };
}

/**
 * Marque comme vues les notifications déjà affichées (pas celles arrivées entre-temps), ou toutes
 * celles d'une inscription dont on a ouvert la salle de cours.
 */
export async function markRead(
  userId: number,
  seen: { upToId: number } | { enrollmentId: number },
) {
  await db.notification.updateMany({
    where: {
      userId,
      readAt: null,
      ...('upToId' in seen ? { id: { lte: seen.upToId } } : { enrollmentId: seen.enrollmentId }),
    },
    data: { readAt: new Date() },
  });
  return listNotifications(userId);
}
