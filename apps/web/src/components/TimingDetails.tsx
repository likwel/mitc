import { STEP_EXIT_LABELS, type StudyTiming } from '@formeo/shared';
import { useQuery } from '@tanstack/react-query';
import { Timer, X } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { api } from '../lib/api';
import { formatDate, formatSpent, formatTime, plural } from '../lib/format';
import { ErrorState, Spinner } from './ui';

/** Total, final, cumul par leçon et journal des étapes d'une formation. */
export function TimingReport({ timing }: { timing: StudyTiming }) {
  const { totalSeconds, finalSeconds, completedAt, lessons, otherSeconds, steps } = timing;
  return (
    <div className="space-y-5">
      <dl className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-2xl bg-brand-50 p-4">
          <dt className="text-sm font-bold text-muted">Temps écoulé</dt>
          <dd className="text-2xl font-extrabold tabular-nums">{formatSpent(totalSeconds)}</dd>
        </div>
        <div className="rounded-2xl bg-brand-50 p-4">
          <dt className="text-sm font-bold text-muted">Temps total final</dt>
          <dd className="text-2xl font-extrabold tabular-nums">
            {finalSeconds === null ? 'À la fin' : formatSpent(finalSeconds)}
          </dd>
          <dd className="text-sm text-muted">
            {completedAt
              ? `Formation terminée le ${formatDate(completedAt)}`
              : 'Figé quand toutes les leçons sont terminées'}
          </dd>
        </div>
      </dl>

      <section>
        <h3 className="font-bold">Temps par leçon</h3>
        {lessons.length || otherSeconds ? (
          <table className="mt-1 w-full text-left">
            <thead className="sr-only">
              <tr>
                <th scope="col">Leçon</th>
                <th scope="col">Temps</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {lessons.map((lesson) => (
                <tr key={lesson.lessonId ?? lesson.title}>
                  <td className="py-2 pr-3">
                    <span className="block leading-snug">{lesson.title}</span>
                    <span className="text-sm text-muted">
                      {lesson.moduleTitle ?? 'Leçon supprimée'}
                    </span>
                  </td>
                  <td className="py-2 text-right font-bold whitespace-nowrap tabular-nums">
                    {formatSpent(lesson.seconds)}
                  </td>
                </tr>
              ))}
              {otherSeconds > 0 && (
                <tr>
                  <td className="py-2 pr-3 text-muted">Temps sans détail par leçon</td>
                  <td className="py-2 text-right font-bold whitespace-nowrap tabular-nums">
                    {formatSpent(otherSeconds)}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        ) : (
          <p className="text-muted">Aucun temps enregistré pour l’instant.</p>
        )}
      </section>

      {steps.length > 0 && (
        <section>
          <h3 className="font-bold">Journal des étapes</h3>
          <p className="text-sm text-muted">
            {steps.length < timing.stepCount
              ? `Les ${steps.length} dernières sur ${timing.stepCount}`
              : plural(timing.stepCount, 'étape')}
          </p>
          <ol aria-label="Journal des étapes" className="mt-1 divide-y divide-line">
            {steps.map((step) => (
              <li key={step.id} className="flex items-start justify-between gap-3 py-2">
                <span className="min-w-0">
                  <span className="block leading-snug">{step.lessonTitle}</span>
                  <span className="text-sm text-muted">
                    {formatDate(step.startedAt)}, {formatTime(step.startedAt)} –{' '}
                    {formatTime(step.endedAt)} ·{' '}
                    {step.exit ? STEP_EXIT_LABELS[step.exit] : 'En cours'}
                  </span>
                </span>
                <strong className="shrink-0 tabular-nums">{formatSpent(step.seconds)}</strong>
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}

function TimingDialog({
  path,
  title,
  onClose,
}: {
  path: string;
  title: string;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useId();
  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);
  const query = useQuery({
    queryKey: ['timing', path],
    queryFn: () => api<StudyTiming>(path),
    staleTime: 0,
    refetchInterval: 10_000,
  });
  return (
    <dialog
      ref={dialog}
      aria-labelledby={heading}
      onClose={onClose}
      // Un clic hors de la fenêtre la ferme.
      onClick={(event) => event.target === dialog.current && dialog.current.close()}
      className="m-auto max-h-[min(44rem,calc(100dvh-2rem))] w-[min(36rem,calc(100%-2rem))] rounded-3xl p-0 text-left text-base font-normal whitespace-normal text-ink shadow-lift backdrop:bg-brand-950/60 backdrop:backdrop-blur-sm open:animate-pop"
    >
      <div className="p-5 sm:p-6">
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h2 id={heading} className="text-xl font-bold">
              Détail du temps
            </h2>
            <p className="text-muted">{title}</p>
          </div>
          <button
            type="button"
            className="icon-btn"
            aria-label="Fermer"
            onClick={() => dialog.current?.close()}
          >
            <X aria-hidden />
          </button>
        </div>
        {query.data ? (
          <TimingReport timing={query.data} />
        ) : query.isError ? (
          <ErrorState error={query.error} onRetry={() => void query.refetch()} />
        ) : (
          <Spinner />
        )}
      </div>
    </dialog>
  );
}

/** Bouton qui ouvre le détail du temps ; il n'est chargé qu'à la demande. */
export function TimingButton({
  path,
  title,
  className = 'btn btn-ghost btn-sm',
  compact = false,
}: {
  /** Adresse de l'API : celle de l'apprenant ou celle de son formateur. */
  path: string;
  title: string;
  className?: string;
  /** Sur téléphone, l'icône seule (le libellé reste lu par les lecteurs d'écran). */
  compact?: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)}>
        <Timer className="size-4" aria-hidden />
        <span className={compact ? 'max-sm:sr-only' : undefined}>Détail du temps</span>
      </button>
      {open && <TimingDialog path={path} title={title} onClose={() => setOpen(false)} />}
    </>
  );
}

export const ownTimingPath = (slug: string) => `/learn/${encodeURIComponent(slug)}/timing`;
