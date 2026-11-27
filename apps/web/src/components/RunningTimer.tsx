import { Link } from 'react-router';
import { formatClock } from '../lib/format';
import { useElapsed, useTimesheet } from '../lib/timesheet';

/** Rappel dans l'en-tête tant qu'un chronomètre tourne. */
export function RunningTimer() {
  const query = useTimesheet();
  const running = query.data?.running;
  const seconds = useElapsed(running?.startedAt, query.data?.serverNow, query.dataUpdatedAt);
  if (!running) return null;
  return (
    <Link
      to="/studio/heures"
      className="inline-flex items-center gap-2 rounded-md border border-red-200 bg-red-50 px-2.5 py-1 font-semibold text-red-800 hover:border-red-400"
    >
      <span aria-hidden className="size-2 animate-pulse rounded-full bg-red-600" />
      <span className="sr-only">Chronomètre en cours : </span>
      <span className="font-mono text-sm tabular-nums">{formatClock(seconds)}</span>
    </Link>
  );
}
