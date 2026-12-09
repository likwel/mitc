/**
 * Journal des étapes : chaque leçon parcourue pendant une séance, avec son début, sa fin et ce
 * qui l'a close. Leur somme donne le temps passé leçon par leçon.
 */
import type { LessonTime, StepExit, StudyStepItem, StudyTiming } from '@formeo/shared';
import type { Tx } from '../../db.js';
import { isRunning, sessionEnd, totalSeconds } from './session.js';

/** Nombre d'étapes renvoyées dans le journal. */
const JOURNAL_SIZE = 100;

interface Lesson {
  id: number;
  title: string;
}

/** Suit une séance en cours : prolonge l'étape ouverte, ou passe à la suivante. */
export async function followStep(
  tx: Tx,
  session: { id: number; startedAt: Date },
  lesson: Lesson | null,
  now: Date,
): Promise<void> {
  const open = await tx.studyStep.findFirst({
    where: { sessionId: session.id, exit: null },
    orderBy: { id: 'desc' },
  });
  if (open) {
    const moved = !!lesson && lesson.id !== open.lessonId;
    await tx.studyStep.update({
      where: { id: open.id },
      data: { endedAt: now, exit: moved ? 'LESSON' : null },
    });
    if (!moved) return;
  }
  if (!lesson) return;
  // La première étape d'une séance commence avec elle : aucune seconde n'est perdue.
  await openStep(tx, session.id, lesson, open ? now : session.startedAt, now);
}

export const openStep = (tx: Tx, sessionId: number, lesson: Lesson, from: Date, until: Date) =>
  tx.studyStep.create({
    data: {
      sessionId,
      lessonId: lesson.id,
      lessonTitle: lesson.title,
      startedAt: from,
      endedAt: until,
    },
  });

/** La séance s'arrête : son étape ouverte aussi. */
export const closeSteps = (tx: Tx, sessionId: number, end: Date, exit: StepExit) =>
  tx.studyStep.updateMany({ where: { sessionId, exit: null }, data: { endedAt: end, exit } });

/** Temps d'une inscription : total, final, cumul par leçon et journal. */
export async function timingOf(tx: Tx, enrollmentId: number): Promise<StudyTiming> {
  // L'une après l'autre : une transaction n'a qu'une connexion.
  const enrollment = await tx.enrollment.findUniqueOrThrow({
    where: { id: enrollmentId },
    select: { courseId: true, completedAt: true, finalSeconds: true },
  });
  const sessions = await tx.studySession.findMany({
    where: { enrollmentId },
    include: {
      steps: true,
      corrections: {
        include: { author: { select: { name: true } } },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      },
    },
  });
  const program = await tx.lesson.findMany({
    where: { module: { courseId: enrollment.courseId } },
    orderBy: [
      { module: { position: 'asc' } },
      { moduleId: 'asc' },
      { position: 'asc' },
      { id: 'asc' },
    ],
    select: { id: true, title: true, module: { select: { title: true } } },
  });
  const now = new Date();

  const steps = sessions
    .flatMap((session) =>
      session.steps.map((step) => {
        const running = !step.exit && isRunning(session, now);
        const end = step.exit ? step.endedAt : sessionEnd(session, now);
        return {
          ...step,
          endedAt: end,
          // Séance abandonnée sans signal de sortie : l'étape s'est arrêtée avec elle.
          exit: step.exit ?? (running ? null : ('TIMEOUT' as const)),
          milliseconds: Math.max(0, end.getTime() - step.startedAt.getTime()),
        };
      }),
    )
    .sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime() || b.id - a.id);

  const spent = new Map<number | string, { title: string; milliseconds: number }>();
  for (const step of steps) {
    const key = step.lessonId ?? step.lessonTitle;
    const entry = spent.get(key) ?? { title: step.lessonTitle, milliseconds: 0 };
    entry.milliseconds += step.milliseconds;
    spent.set(key, entry);
  }
  const toTime = (
    lessonId: number | null,
    title: string,
    moduleTitle: string | null,
    milliseconds: number,
  ): LessonTime => ({ lessonId, title, moduleTitle, seconds: Math.floor(milliseconds / 1000) });
  // Dans l'ordre du programme, puis les leçons supprimées depuis.
  const lessons = [
    ...program.flatMap((lesson) => {
      const entry = spent.get(lesson.id);
      return entry
        ? [toTime(lesson.id, lesson.title, lesson.module.title, entry.milliseconds)]
        : [];
    }),
    ...[...spent]
      .filter(([key]) => typeof key === 'string')
      .map(([, entry]) => toTime(null, entry.title, null, entry.milliseconds)),
  ];

  const total = totalSeconds(sessions, now);
  const detailed = steps.reduce((sum, step) => sum + step.milliseconds, 0);
  const journal: StudyStepItem[] = steps.slice(0, JOURNAL_SIZE).map((step) => ({
    id: step.id,
    lessonTitle: step.lessonTitle,
    startedAt: step.startedAt.toISOString(),
    endedAt: step.endedAt.toISOString(),
    seconds: Math.floor(step.milliseconds / 1000),
    exit: step.exit,
  }));
  const recent = [...sessions]
    .sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime() || b.id - a.id)
    .slice(0, JOURNAL_SIZE)
    .map((session) => {
      const end = sessionEnd(session, now);
      return {
        id: session.id,
        startedAt: session.startedAt.toISOString(),
        endedAt: end.toISOString(),
        seconds: Math.max(0, Math.floor((end.getTime() - session.startedAt.getTime()) / 1000)),
        inCall: session.inCall,
        manual: session.manual,
        running: isRunning(session, now),
        corrections: session.corrections.map((correction) => ({
          id: correction.id,
          beforeSeconds: correction.beforeSeconds,
          afterSeconds: correction.afterSeconds,
          reason: correction.reason,
          authorName: correction.author?.name ?? null,
          createdAt: correction.createdAt.toISOString(),
        })),
      };
    });
  return {
    program: program.map((lesson) => ({
      lessonId: lesson.id,
      title: lesson.title,
      moduleTitle: lesson.module.title,
    })),
    sessions: recent,
    sessionCount: sessions.length,
    totalSeconds: total,
    finalSeconds: enrollment.finalSeconds,
    completedAt: enrollment.completedAt?.toISOString() ?? null,
    lessons,
    otherSeconds: Math.max(0, total - Math.floor(detailed / 1000)),
    steps: journal,
    stepCount: steps.length,
  };
}
