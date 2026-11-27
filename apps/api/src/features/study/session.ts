/** Règles de durée des séances d'étude, sans accès à la base. */
import { MAX_SESSION_SECONDS, STUDY_TIMEOUT_SECONDS } from '@formeo/shared';

export interface SessionTimes {
  startedAt: Date;
  lastSeenAt: Date;
  endedAt: Date | null;
}

export function isRunning(session: SessionTimes, now: Date): boolean {
  return (
    !session.endedAt &&
    now.getTime() - session.lastSeenAt.getTime() <= STUDY_TIMEOUT_SECONDS * 1000 &&
    now.getTime() - session.startedAt.getTime() < MAX_SESSION_SECONDS * 1000
  );
}

/** Fin retenue : maintenant si la séance tourne, sinon le dernier signal reçu. */
export function sessionEnd(session: SessionTimes, now: Date): Date {
  const end = session.endedAt ?? (isRunning(session, now) ? now : session.lastSeenAt);
  const limit = session.startedAt.getTime() + MAX_SESSION_SECONDS * 1000;
  return new Date(Math.min(end.getTime(), limit));
}

export const runningSession = <T extends SessionTimes>(sessions: T[], now: Date) =>
  sessions.find((session) => isRunning(session, now));

export const totalSeconds = (sessions: SessionTimes[], now: Date) =>
  sessions.reduce(
    (total, session) =>
      total +
      Math.max(
        0,
        Math.floor((sessionEnd(session, now).getTime() - session.startedAt.getTime()) / 1000),
      ),
    0,
  );
