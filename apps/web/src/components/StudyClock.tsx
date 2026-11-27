import { Pause, Play } from 'lucide-react';
import { formatClock } from '../lib/format';
import type { StudyClockView } from '../lib/study';

/** Chronomètre de séance ; sans « pause » ni « reprendre », on ne fait que le regarder. */
export function StudyClock({
  session,
  learnerName,
}: {
  session: StudyClockView & { pause?: () => void; resume?: () => void };
  /** Renseigné quand le chronomètre est celui d'une autre personne. */
  learnerName?: string;
}) {
  const { running, paused, seconds, pause, resume } = session;
  const Icon = paused ? Play : Pause;
  const control = paused ? resume : pause;
  return (
    <div
      className={`flex shrink-0 items-center gap-1 rounded-full border py-1 pl-3 ${control ? 'pr-1' : 'min-h-[2.375rem] pr-3'} ${running ? 'border-emerald-300 bg-emerald-50' : 'border-line bg-surface'}`}
      title={
        learnerName
          ? `Chronomètre de ${learnerName}`
          : 'Votre formateur voit quand vous êtes en séance.'
      }
    >
      <span
        aria-hidden
        className={`size-2 rounded-full max-sm:hidden ${running ? 'animate-pulse bg-emerald-600' : 'bg-slate-400'}`}
      />
      <span
        role="timer"
        aria-label="Durée de la séance"
        className="font-mono font-bold whitespace-nowrap tabular-nums"
      >
        {paused ? 'En pause' : formatClock(seconds)}
      </span>
      {control && (
        <button
          type="button"
          className="icon-btn !size-7"
          aria-label={paused ? 'Reprendre la séance' : 'Mettre la séance en pause'}
          onClick={control}
        >
          <Icon className="size-3.5 fill-current" aria-hidden />
        </button>
      )}
    </div>
  );
}
