/** Ce qu'il faut lire d'une inscription pour la facturer. */
import { isRunning, type SessionTimes } from '../study/session.js';
import type { Followed } from './balance.js';

/** Relations à charger avec une inscription. */
export const billingInclude = {
  progress: { select: { lessonId: true } },
  payments: { where: { cancelledAt: null }, select: { moduleId: true, amountAr: true } },
  chapterTimes: { select: { moduleId: true, seconds: true, finalSeconds: true } },
  studySessions: { where: { endedAt: null } },
} as const;

export interface BillingRecord {
  completedAt: Date | null;
  progress: { lessonId: number }[];
  payments: { moduleId: number | null; amountAr: number }[];
  chapterTimes: { moduleId: number; seconds: number; finalSeconds: number | null }[];
  studySessions: (SessionTimes & { moduleId: number | null })[];
}

/**
 * Secondes facturées par module : le temps chronométré, séance en cours comprise ; une fois la
 * formation terminée, le temps figé à cet instant (les révisions ne sont pas facturées).
 */
export function billedSeconds(record: BillingRecord, now: Date): Map<number, number> {
  if (record.completedAt) {
    return new Map(record.chapterTimes.map((t) => [t.moduleId, t.finalSeconds ?? 0]));
  }
  const seconds = new Map(record.chapterTimes.map((t) => [t.moduleId, t.seconds]));
  const running = record.studySessions.find((session) => isRunning(session, now));
  if (running?.moduleId) {
    const spent = Math.max(0, Math.round((now.getTime() - running.lastSeenAt.getTime()) / 1000));
    seconds.set(running.moduleId, (seconds.get(running.moduleId) ?? 0) + spent);
  }
  return seconds;
}

export const followedFrom = (record: BillingRecord, now = new Date()): Followed => ({
  doneLessonIds: record.progress.map((progress) => progress.lessonId),
  seconds: billedSeconds(record, now),
  completed: !!record.completedAt,
  payments: record.payments,
});
