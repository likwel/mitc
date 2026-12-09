/**
 * Séances modifiées ou ajoutées par un administrateur. Le temps facturé par chapitre suit, et le
 * temps figé d'une formation terminée aussi. Raccourcir une séance retire le temps à sa fin ;
 * l'allonger l'ajoute à sa dernière étape.
 */
import type { SessionCorrectionInput, SessionCreateInput } from '@formeo/shared';
import type { Tx } from '../../db.js';
import { conflict, HttpError, notFound } from '../../lib/errors.js';
import { lockEnrollment } from '../learning/progress.js';
import { isRunning, sessionEnd } from './session.js';

export interface Span {
  moduleId: number | null;
  startedAt: Date;
  endedAt: Date;
}

/**
 * Secondes à ajouter (ou retirer) à chaque chapitre quand la fin d'une séance passe de
 * « oldEnd » à « newEnd ». La somme vaut l'écart de durée, moins le temps sans chapitre.
 */
export function moduleDeltas({
  startedAt,
  oldEnd,
  newEnd,
  steps,
  fallback,
}: {
  startedAt: Date;
  oldEnd: Date;
  newEnd: Date;
  /** Étapes de la séance, dans l'ordre. */
  steps: Span[];
  /** Dernier chapitre de la séance, pour le temps que les étapes ne décrivent pas. */
  fallback: number | null;
}): Map<number, number> {
  const whole = (end: Date) =>
    Math.max(0, Math.floor((end.getTime() - startedAt.getTime()) / 1000));
  const target = whole(newEnd) - whole(oldEnd);
  const parts = new Map<number | null, number>();
  const add = (moduleId: number | null, ms: number) =>
    parts.set(moduleId, (parts.get(moduleId) ?? 0) + ms);

  if (newEnd > oldEnd) {
    add(steps.at(-1)?.moduleId ?? fallback, newEnd.getTime() - oldEnd.getTime());
  } else {
    let described = 0;
    for (const step of steps) {
      const from = Math.max(step.startedAt.getTime(), newEnd.getTime());
      const overlap = Math.max(0, Math.min(step.endedAt.getTime(), oldEnd.getTime()) - from);
      described += overlap;
      add(step.moduleId, -overlap);
    }
    add(fallback, -Math.max(0, oldEnd.getTime() - newEnd.getTime() - described));
  }

  const seconds = new Map([...parts].map(([id, ms]) => [id, Math.round(ms / 1000)]));
  // Les arrondis ne doivent ni créer ni perdre une seconde.
  const rest = target - [...seconds.values()].reduce((total, value) => total + value, 0);
  const largest = [...seconds].sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))[0];
  if (rest && largest) seconds.set(largest[0], largest[1] + rest);
  return new Map(
    [...seconds].filter((entry): entry is [number, number] => entry[0] !== null && entry[1] !== 0),
  );
}

/**
 * Reporte sur le temps facturé les secondes ajoutées (ou retirées) à une séance commencée à
 * « startedAt » : « deltas » par chapitre, « total » pour la formation.
 */
async function billTime(
  tx: Tx,
  enrollmentId: number,
  startedAt: Date,
  deltas: Map<number, number>,
  total: number,
): Promise<void> {
  const enrollment = await tx.enrollment.findUniqueOrThrow({
    where: { id: enrollmentId },
    select: { completedAt: true, finalSeconds: true },
  });
  // Après la fin de la formation, les révisions ne sont pas facturées : le temps figé reste.
  const billedFinal = !!enrollment.completedAt && startedAt < enrollment.completedAt;
  for (const [moduleId, delta] of deltas) {
    // Le chapitre a pu être supprimé entre-temps.
    if (!(await tx.module.count({ where: { id: moduleId } }))) continue;
    const key = { enrollmentId_moduleId: { enrollmentId, moduleId } };
    const time = await tx.chapterTime.findUnique({ where: key });
    const data = {
      seconds: Math.max(0, (time?.seconds ?? 0) + delta),
      ...(billedFinal && { finalSeconds: Math.max(0, (time?.finalSeconds ?? 0) + delta) }),
    };
    await tx.chapterTime.upsert({
      where: key,
      create: { enrollmentId, moduleId, ...data },
      update: data,
    });
  }
  if (billedFinal && enrollment.finalSeconds !== null) {
    await tx.enrollment.update({
      where: { id: enrollmentId },
      data: { finalSeconds: Math.max(0, enrollment.finalSeconds + total) },
    });
  }
}

export async function applyCorrection(
  tx: Tx,
  enrollmentId: number,
  sessionId: number,
  { seconds, reason }: SessionCorrectionInput,
  authorId: number,
): Promise<void> {
  // Les signaux de l'apprenant attendent la fin de la correction.
  await lockEnrollment(tx, enrollmentId);
  const session = await tx.studySession.findFirst({
    where: { id: sessionId, enrollmentId },
  });
  if (!session) throw notFound('Séance introuvable.');
  const now = new Date();
  if (isRunning(session, now)) {
    throw conflict('Cette séance est en cours : corrigez-la une fois terminée.', 'session_running');
  }
  const oldEnd = sessionEnd(session, now);
  const before = Math.max(0, Math.floor((oldEnd.getTime() - session.startedAt.getTime()) / 1000));
  if (seconds === before) return;
  const newEnd = new Date(session.startedAt.getTime() + seconds * 1000);
  if (newEnd > now) {
    throw new HttpError(
      400,
      'future_session',
      'Avec cette durée, la séance finirait dans le futur.',
      {
        seconds: 'La séance finirait dans le futur.',
      },
    );
  }

  const steps = await tx.studyStep.findMany({
    where: { sessionId },
    include: { lesson: { select: { moduleId: true } } },
    orderBy: [{ startedAt: 'asc' }, { id: 'asc' }],
  });
  const deltas = moduleDeltas({
    startedAt: session.startedAt,
    oldEnd,
    newEnd,
    fallback: session.moduleId,
    steps: steps.map((step) => ({
      moduleId: step.lesson?.moduleId ?? session.moduleId,
      startedAt: step.startedAt,
      // Une étape restée ouverte s'est arrêtée avec la séance.
      endedAt: step.exit ? step.endedAt : oldEnd,
    })),
  });

  await billTime(tx, enrollmentId, session.startedAt, deltas, seconds - before);

  // Le journal des étapes suit la nouvelle fin.
  await tx.studyStep.deleteMany({ where: { sessionId, startedAt: { gte: newEnd } } });
  await tx.studyStep.updateMany({
    where: { sessionId, OR: [{ endedAt: { gt: newEnd } }, { exit: null }] },
    data: { endedAt: newEnd },
  });
  await tx.studyStep.updateMany({ where: { sessionId, exit: null }, data: { exit: 'LEAVE' } });
  if (newEnd > oldEnd) {
    const last = await tx.studyStep.findFirst({
      where: { sessionId },
      orderBy: [{ startedAt: 'desc' }, { id: 'desc' }],
    });
    if (last) await tx.studyStep.update({ where: { id: last.id }, data: { endedAt: newEnd } });
  }
  await tx.studySession.update({
    where: { id: sessionId },
    data: { endedAt: newEnd, lastSeenAt: newEnd },
  });
  await tx.studyCorrection.create({
    data: { sessionId, beforeSeconds: before, afterSeconds: seconds, reason, authorId },
  });
}

/** Ajoute à une inscription une séance passée, qui ne chevauche aucune autre. */
export async function addSession(
  tx: Tx,
  enrollmentId: number,
  { startedAt, seconds, lessonId, reason }: SessionCreateInput,
  authorId: number,
): Promise<void> {
  // Les signaux de l'apprenant attendent : aucune séance n'apparaît pendant la vérification.
  await lockEnrollment(tx, enrollmentId);
  const lesson = await tx.lesson.findFirst({
    where: { id: lessonId, module: { course: { enrollments: { some: { id: enrollmentId } } } } },
    select: { id: true, title: true, moduleId: true },
  });
  if (!lesson) throw notFound('Leçon introuvable dans cette formation.');

  const now = new Date();
  const from = new Date(startedAt);
  const until = new Date(from.getTime() + seconds * 1000);
  if (until > now) {
    throw new HttpError(400, 'future_session', 'La séance finirait dans le futur.', {
      startedAt: 'La séance finirait dans le futur.',
    });
  }
  const earlier = await tx.studySession.findMany({
    where: { enrollmentId, startedAt: { lt: until } },
    orderBy: [{ startedAt: 'desc' }, { id: 'desc' }],
  });
  const overlaps = earlier.some((session) => {
    const end = sessionEnd(session, now);
    // Une séance ramenée à zéro n'occupe plus de temps.
    return end > from && end > session.startedAt;
  });
  if (overlaps) {
    throw conflict('Une autre séance occupe déjà une partie de cet horaire.', 'session_overlap');
  }
  const latest = await tx.studySession.findFirst({
    where: { enrollmentId },
    orderBy: [{ startedAt: 'desc' }, { id: 'desc' }],
  });

  const session = await tx.studySession.create({
    data: {
      enrollmentId,
      startedAt: from,
      lastSeenAt: until,
      endedAt: until,
      moduleId: lesson.moduleId,
      manual: true,
      // Devenue la dernière séance, elle ne doit pas lever la pause de l'apprenant.
      paused: !!latest && latest.startedAt <= from && latest.paused,
    },
  });
  await tx.studyStep.create({
    data: {
      sessionId: session.id,
      lessonId: lesson.id,
      lessonTitle: lesson.title,
      startedAt: from,
      endedAt: until,
      exit: 'LEAVE',
    },
  });
  await billTime(tx, enrollmentId, from, new Map([[lesson.moduleId, seconds]]), seconds);
  await tx.studyCorrection.create({
    data: { sessionId: session.id, beforeSeconds: 0, afterSeconds: seconds, reason, authorId },
  });
}
