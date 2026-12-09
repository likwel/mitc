import type {
  LearnerList,
  SessionCorrectionInput,
  SessionCreateInput,
  StudyState,
  StudyTiming,
  User,
} from '@formeo/shared';
import { db, type Tx } from '../../db.js';
import { avatarUrl } from '../../lib/avatar.js';
import { forbidden, notFound } from '../../lib/errors.js';
import { broadcast, isMember } from '../calls/rooms.js';
import { assertOpen } from '../catalog/visibility.js';
import { notify } from '../notifications/notifications.service.js';
import { billingOf } from '../payments/balance.js';
import { billingInclude, followedFrom } from '../payments/followed.js';
import { addSession, applyCorrection } from './correction.js';
import { followedBy } from './followed.js';
import { isRunning, runningSession, sessionEnd, totalSeconds } from './session.js';
import { closeSteps, followStep, openStep, timingOf } from './steps.js';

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

/** Le détail du temps passé par l'apprenant sur sa formation. */
export async function ownTiming(userId: number, slug: string): Promise<StudyTiming> {
  const enrollment = await findEnrollment(userId, slug);
  return timingOf(db, enrollment.id);
}

/** Le même détail, pour le formateur du cours ou un administrateur. */
export async function learnerTiming(user: User, enrollmentId: number): Promise<StudyTiming> {
  const enrollment = await db.enrollment.findFirst({
    where: { id: enrollmentId, ...followedBy(user) },
    select: { id: true },
  });
  if (!enrollment) throw notFound('Apprenant introuvable.');
  return timingOf(db, enrollment.id);
}

/** Change le temps d'un apprenant ; en salle, son chronomètre le montre aussitôt. */
async function changeTime(
  user: User,
  enrollmentId: number,
  change: (tx: Tx) => Promise<void>,
): Promise<StudyTiming> {
  const enrollment = await db.enrollment.findFirst({
    where: { id: enrollmentId, ...followedBy(user) },
    select: {
      id: true,
      userId: true,
      courseId: true,
      course: { select: { instructorId: true } },
    },
  });
  if (!enrollment) throw notFound('Apprenant introuvable.');
  const state = await db.$transaction(async (tx) => {
    await change(tx);
    return stateOf(tx, enrollment.id);
  });
  const { id, courseId, course, userId } = enrollment;
  share({ id, courseId, instructorId: course.instructorId }, userId, state);
  return timingOf(db, id);
}

/** Un administrateur modifie la durée d'une séance. */
export const correctSession = (
  user: User,
  enrollmentId: number,
  sessionId: number,
  input: SessionCorrectionInput,
) =>
  changeTime(user, enrollmentId, (tx) =>
    applyCorrection(tx, enrollmentId, sessionId, input, user.id),
  );

/** Un administrateur ajoute une séance passée. */
export const createSession = (user: User, enrollmentId: number, input: SessionCreateInput) =>
  changeTime(user, enrollmentId, (tx) => addSession(tx, enrollmentId, input, user.id));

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

/**
 * Démarre la séance, ou signale qu'elle continue sur la leçon affichée. Une séance mise en pause
 * (sur n'importe quelle page) ne repart que sur une reprise voulue.
 */
export async function keepStudying(
  userId: number,
  slug: string,
  lessonId?: number,
  resume = false,
): Promise<StudyState> {
  const enrollment = await findEnrollment(userId, slug);
  const state = await db.$transaction(async (tx) => {
    await lock(tx, enrollment.id);
    const now = new Date();
    const latest = await tx.studySession.findFirst({
      where: { enrollmentId: enrollment.id },
      orderBy: [{ startedAt: 'desc' }, { id: 'desc' }],
    });
    if (!resume && latest?.paused && latest.endedAt) return stateOf(tx, enrollment.id);
    const lesson = lessonId
      ? await tx.lesson.findFirst({
          where: { id: lessonId, module: { courseId: enrollment.courseId } },
          select: { id: true, title: true, moduleId: true },
        })
      : null;

    // Présent dans la visio à ce signal : la séance en garde la marque.
    const inCall = isMember(enrollment.courseId, userId) || undefined;
    if (latest && isRunning(latest, now)) {
      await countChapter(tx, latest, now);
      await tx.studySession.update({
        where: { id: latest.id },
        data: { lastSeenAt: now, moduleId: lesson?.moduleId, inCall },
      });
      await followStep(tx, latest, lesson, now);
    } else {
      if (latest && !latest.endedAt) {
        const end = sessionEnd(latest, now);
        await tx.studySession.update({ where: { id: latest.id }, data: { endedAt: end } });
        await closeSteps(tx, latest.id, end, 'TIMEOUT');
      }
      const session = await tx.studySession.create({
        data: {
          enrollmentId: enrollment.id,
          startedAt: now,
          lastSeenAt: now,
          moduleId: lesson?.moduleId ?? latest?.moduleId,
          inCall,
        },
      });
      if (lesson) await openStep(tx, session.id, lesson, now, now);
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

/** Termine les séances ouvertes d'une inscription et, à la pause, retient celle-ci. */
async function endSessions(tx: Tx, enrollmentId: number, paused: boolean) {
  await lock(tx, enrollmentId);
  const now = new Date();
  const open = await tx.studySession.findMany({ where: { enrollmentId, endedAt: null } });
  for (const session of open) {
    const end = sessionEnd(session, now);
    await countChapter(tx, session, end);
    const exit = !isRunning(session, now) ? 'TIMEOUT' : paused ? 'PAUSE' : 'LEAVE';
    await closeSteps(tx, session.id, end, exit);
    await tx.studySession.update({
      where: { id: session.id },
      data: { endedAt: end, lastSeenAt: now, paused },
    });
  }
  if (!paused) return;
  // Déjà arrêtée (page quittée juste avant) : elle devient tout de même « en pause ».
  const latest = await tx.studySession.findFirst({
    where: { enrollmentId },
    orderBy: [{ startedAt: 'desc' }, { id: 'desc' }],
  });
  if (latest && !latest.paused) {
    await tx.studySession.update({ where: { id: latest.id }, data: { paused: true } });
  }
}

/**
 * Quitter une page arrête la séance de cette formation. La pause, elle, arrête toutes les
 * séances en cours de la personne, quelle que soit la page.
 */
export async function stopStudying(
  userId: number,
  slug: string,
  paused = false,
): Promise<StudyState> {
  const enrollment = await findEnrollment(userId, slug);
  const others = paused
    ? await db.enrollment.findMany({
        where: {
          userId,
          id: { not: enrollment.id },
          studySessions: { some: { endedAt: null } },
        },
        select: { id: true, courseId: true, course: { select: { instructorId: true } } },
      })
    : [];
  const state = await db.$transaction(async (tx) => {
    await endSessions(tx, enrollment.id, paused);
    return stateOf(tx, enrollment.id);
  });
  for (const other of others) {
    const elsewhere = await db.$transaction(async (tx) => {
      await endSessions(tx, other.id, true);
      return stateOf(tx, other.id);
    });
    const { id, courseId, course } = other;
    share({ id, courseId, instructorId: course.instructorId }, userId, elsewhere);
  }
  return share(enrollment, userId, state);
}

/** Apprenants des formations du formateur (toutes pour un administrateur). */
export async function listLearners(user: User): Promise<LearnerList> {
  const enrollments = await db.enrollment.findMany({
    where: followedBy(user),
    orderBy: { id: 'desc' },
    take: 300,
    include: {
      user: { select: { name: true, avatarKey: true } },
      payments: billingInclude.payments,
      chapterTimes: billingInclude.chapterTimes,
      course: {
        select: {
          title: true,
          slug: true,
          instructorId: true,
          instructor: { select: { hourlyRateAr: true } },
          modules: {
            orderBy: [{ position: 'asc' }, { id: 'asc' }],
            select: {
              id: true,
              title: true,
              hourlyRateAr: true,
              lessons: { select: { id: true, durationMinutes: true } },
            },
          },
        },
      },
      studySessions: true,
      progress: { select: { lessonId: true } },
    },
  });
  const now = new Date();
  const items = enrollments.map((enrollment) => {
    const lessons = enrollment.course.modules.reduce((t, m) => t + m.lessons.length, 0);
    const done = enrollment.progress.map((progress) => progress.lessonId);
    const seen = enrollment.studySessions.map((s) => s.lastSeenAt.getTime());
    return {
      enrollmentId: enrollment.id,
      userId: enrollment.userId,
      learnerName: enrollment.user.name,
      avatarUrl: avatarUrl(enrollment.user.avatarKey),
      courseTitle: enrollment.course.title,
      courseSlug: enrollment.course.slug,
      percent: lessons ? Math.floor((done.length / lessons) * 100) : 0,
      billing: billingOf(
        enrollment.course.modules,
        enrollment.course.instructor.hourlyRateAr,
        followedFrom(enrollment, now),
      ),
      sessionStartedAt:
        runningSession(enrollment.studySessions, now)?.startedAt.toISOString() ?? null,
      totalSeconds: totalSeconds(enrollment.studySessions, now),
      finalSeconds: enrollment.finalSeconds,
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
