import { AlarmClock } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { formatDuration } from '../lib/format';

const key = (enrollmentId: number, moduleId: number) =>
  `formeo:temps-chapitre:${enrollmentId}:${moduleId}`;

/** Le navigateur peut refuser la mémorisation (navigation privée) : on s'en passe. */
function remembered(name: string) {
  try {
    return localStorage.getItem(name) !== null;
  } catch {
    return false;
  }
}
function remember(name: string) {
  try {
    localStorage.setItem(name, '1');
  } catch {
    // La réponse reste connue tant que la page est ouverte.
  }
}

/**
 * Prévient quand le temps passé sur un chapitre atteint sa durée estimée, une fois par
 * chapitre : on continue, ou on le quitte.
 */
export function ChapterTimeAlert({
  enrollmentId,
  chapter,
  seconds,
  learnerName,
  quitLabel = 'Quitter le chapitre',
  onQuit,
}: {
  enrollmentId: number;
  chapter: { id: number; title: string; minutes: number } | undefined;
  /** Temps passé sur ce chapitre. */
  seconds: number;
  /** Renseigné quand on suit le temps d'une autre personne. */
  learnerName?: string;
  quitLabel?: string;
  onQuit: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [answered, setAnswered] = useState<string[]>([]);
  const name = chapter ? key(enrollmentId, chapter.id) : '';
  const due =
    !!chapter &&
    chapter.minutes > 0 &&
    seconds >= chapter.minutes * 60 &&
    !answered.includes(name) &&
    !remembered(name);

  useEffect(() => {
    if (due && !dialog.current?.open) dialog.current?.showModal();
  }, [due]);

  if (!due) return null;
  const answer = () => {
    remember(name);
    dialog.current?.close();
    setAnswered((all) => [...all, name]);
  };
  return (
    <dialog
      ref={dialog}
      role="alertdialog"
      aria-labelledby="chapter-time-title"
      aria-describedby="chapter-time-message"
      // Échap : on continue.
      onCancel={(event) => {
        event.preventDefault();
        answer();
      }}
      className="m-auto w-[min(28rem,calc(100%-2rem))] rounded-3xl p-0 text-ink shadow-lift backdrop:bg-brand-950/60 backdrop:backdrop-blur-sm open:animate-pop"
    >
      <div className="p-7 text-center">
        <span className="mx-auto flex size-14 items-center justify-center rounded-full bg-amber-100 text-amber-800">
          <AlarmClock className="size-7" aria-hidden />
        </span>
        <h2 id="chapter-time-title" className="mt-4 text-xl font-bold">
          Temps estimé atteint
        </h2>
        <p id="chapter-time-message" className="mt-2 text-muted">
          {learnerName ? `${learnerName} a passé` : 'Vous avez passé'}{' '}
          {formatDuration(chapter.minutes)} sur le chapitre « {chapter.title} », sa durée estimée.
          La progression est conservée.
        </p>
        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          <button type="button" autoFocus className="btn btn-primary" onClick={answer}>
            Continuer le chapitre
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              answer();
              onQuit();
            }}
          >
            {quitLabel}
          </button>
        </div>
      </div>
    </dialog>
  );
}
