import type { LearnerList, StudyState, User } from '@formeo/shared';
import { db, type Tx } from '../../db.js';
import { forbidden, notFound } from '../../lib/errors.js';
import { broadcast } from '../calls/rooms.js';
import { assertOpen } from '../catalog/visibility.js';
import { notify } from '../notifications/notifications.service.js';
import { isRunning, runningSession, sessionEnd, totalSeconds } from './session.js';

/** Après une interruption plus courte, le formateur n'est pas prévenu à nouveau. */
export const NOTIFY_AFTER_MINUTES = 15;

async function findEnrollment(userId: number, slug: string) {
  const course = await db.course.findUnique({
    where: { slug },
    select: { id: true, instructorId: true },
  });
  if (!course) throw notFound('Formation introuvable.');
  const enrollment = await db.enrollment.findUnique({
    where: { userId_courseId: { userId, courseId: course.id } },
    select: { id: true },
  });
  if (!enrollment) throw forbidden('Inscrivez-vous à la formation pour la suivre.');
  await assertOpen(db, course.id, userId);
  return { id: enrollment.id, courseId: course.id, instructorId: course.instructorId };
}

const seconds = (from: Date, to: Date) =>
  Math.max(0, Math.round((to.getTime() - from.getTime()) / 1000));

/** Chronomètre d'une inscription : le même pour l'apprenant et pour son formateur. */
export async function stateOf(tx: Tx, enrollmentId: number): Promise<StudyState> {
  // L'une après l'autre : une transaction n'a qu'une connexion.
  const sessions = await tx.studySession.findMany({
    where: { enrollmentId },
    orderBy: [{ startedAt: 'asc' }, { id: 'asc' }],
  });
  const times = await tx.chapterTime.findMany({ where: { enrollmentId } });
  const now = new Date();
  const running = runningSession(sessions, now);
  const latest = running ?? sessions.at(-1);
  const chapters: Record<string, number> = Object.fromEntries(
    times.map((time) => [String(time.moduleId), time.seconds]),
  );
  // Le temps écoulé depuis le dernier signal compte déjà à l'écran.
  if (running?.moduleId) {
    const key = String(running.moduleId);
    chapters[key] = (chapters[key] ?? 0) + seconds(running.lastSeenAt, now);
  }
  return {
    startedAt: running?.startedAt.toISOString() ?? null,
    totalSeconds: totalSeconds(sessions, now),
    serverNow: now.toISOString(),
    paused: !running && !!latest?.paused,
    moduleId: latest?.moduleId ?? null,
    chapters,
  };
}

export async function studyState(userId: number, slug: string): Promise<StudyState> {
  const enrollment = await findEnrollment(userId, slug);
  return stateOf(db, enrollment.id);
}

/** Verrou de ligne : deux onglets ouverts partagent la même séance. */
const lock = (tx: Tx, enrollmentId: number) =>
  tx.$queryRaw`SELECT id FROM enrollments WHERE id = ${enrollmentId} FOR UPDATE`;

/** Ajoute à un chapitre le temps écoulé entre deux signaux. */
async function countChapter(
  tx: Tx,
  session: { enrollmentId: number; moduleId: number | null; lastSeenAt: Date },
  until: Date,
) {
  const spent = seconds(session.lastSeenAt, until);
  const { enrollmentId, moduleId } = session;
  // Le chapitre a pu être supprimé entre-temps.
  if (!moduleId || !spent || !(await tx.module.count({ where: { id: moduleId } }))) return;
  await tx.chapterTime.upsert({
    where: { enrollmentId_moduleId: { enrollmentId, moduleId } },
    create: { enrollmentId, moduleId, seconds: spent },
    update: { seconds: { increment: spent } },
  });
}

/** Montre aussitôt le chronomètre à l'apprenant et au formateur présents en salle de cours. */
const share = (
  { id, courseId, instructorId }: { id: number; courseId: number; instructorId: number },
  userId: number,
  state: StudyState,
) => {
  broadcast(courseId, 'study', { enrollmentId: id, state }, [userId, instructorId]);
  return state;
};

/** Démarre la séance, ou signale qu'elle continue sur la leçon affichée. */
export async function keepStudying(
  userId: number,
  slug: string,
  lessonId?: number,
): Promise<StudyState> {
  const enrollment = await findEnrollment(userId, slug);
  const state = await db.$transaction(async (tx) => {
    await lock(tx, enrollment.id);
    const now = new Date();
    const latest = await tx.studySession.findFirst({
      where: { enrollmentId: enrollment.id },
      orderBy: [{ startedAt: 'desc' }, { id: 'desc' }],
    });
    const lesson = lessonId
      ? await tx.lesson.findFirst({
          where: { id: lessonId, module: { courseId: enrollment.courseId } },
          select: { moduleId: true },
        })
      : null;

    if (latest && isRunning(latest, now)) {
      await countChapter(tx, latest, now);
      await tx.studySession.update({
        where: { id: latest.id },
        data: { lastSeenAt: now, moduleId: lesson?.moduleId },
      });
    } else {
      if (latest && !latest.endedAt) {
        await tx.studySession.update({
          where: { id: latest.id },
          data: { endedAt: sessionEnd(latest, now) },
        });
      }
      await tx.studySession.create({
        data: {
          enrollmentId: enrollment.id,
          startedAt: now,
          lastSeenAt: now,
          moduleId: lesson?.moduleId ?? latest?.moduleId,
        },
      });
      const quietSince = now.getTime() - NOTIFY_AFTER_MINUTES * 60_000;
      if (!latest || sessionEnd(latest, now).getTime() < quietSince) {
        await notify(tx, {
          userId: enrollment.instructorId,
          actorId: userId,
          enrollmentId: enrollment.id,
          type: 'SESSION_STARTED',
        });
      }
    }
    return stateOf(tx, enrollment.id);
  });
  return share(enrollment, userId, state);
}

export async function stopStudying(
  userId: number,
  slug: string,
  paused = false,
): Promise<StudyState> {
  const enrollment = await findEnrollment(userId, slug);
  const state = await db.$transaction(async (tx) => {
    await lock(tx, enrollment.id);
    const now = new Date();
    const open = await tx.studySession.findMany({
      where: { enrollmentId: enrollment.id, endedAt: null },
    });
    for (const session of open) {
      const end = sessionEnd(session, now);
      await countChapter(tx, session, end);
      await tx.studySession.update({
        where: { id: session.id },
        data: { endedAt: end, lastSeenAt: now, paused },
      });
    }
    return stateOf(tx, enrollment.id);
  });
  return share(enrollment, userId, state);
}

/** Apprenants des formations du formateur (toutes pour un administrateur). */
export async function listLearners(user: User): Promise<LearnerList> {
  const enrollments = await db.enrollment.findMany({
    where: {
      userId: { not: user.id },
      course: {
        deletedAt: null,
        instructorId: user.role === 'ADMIN' ? undefined : user.id,
      },
    },
    orderBy: { id: 'desc' },
    take: 300,
    include: {
      user: { select: { name: true } },
      course: {
        select: {
          title: true,
          slug: true,
          instructorId: true,
          modules: { select: { _count: { select: { lessons: true } } } },
        },
      },
      studySessions: true,
      _count: { select: { progress: true } },
    },
  });
  const now = new Date();
  const items = enrollments.map((enrollment) => {
    const lessons = enrollment.course.modules.reduce((t, m) => t + m._count.lessons, 0);
    const seen = enrollment.studySessions.map((s) => s.lastSeenAt.getTime());
    return {
      enrollmentId: enrollment.id,
      learnerName: enrollment.user.name,
      courseTitle: enrollment.course.title,
      courseSlug: enrollment.course.slug,
      percent: lessons ? Math.floor((enrollment._count.progress / lessons) * 100) : 0,
      sessionStartedAt:
        runningSession(enrollment.studySessions, now)?.startedAt.toISOString() ?? null,
      totalSeconds: totalSeconds(enrollment.studySessions, now),
      lastSeenAt: seen.length ? new Date(Math.max(...seen)).toISOString() : null,
      canCall: enrollment.course.instructorId === user.id,
    };
  });
  // Les apprenants en séance d'abord, puis les plus récemment actifs.
  items.sort(
    (a, b) =>
      Number(!!b.sessionStartedAt) - Number(!!a.sessionStartedAt) ||
      (b.lastSeenAt ?? '').localeCompare(a.lastSeenAt ?? ''),
  );
  return { items, serverNow: now.toISOString() };
}
