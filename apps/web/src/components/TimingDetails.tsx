import {
  MAX_SESSION_SECONDS,
  STEP_EXIT_LABELS,
  type SessionCorrectionInput,
  type SessionCreateInput,
  type StudyTiming,
  type TimedSession,
} from '@formeo/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Timer, Video, X } from 'lucide-react';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { api } from '../lib/api';
import { formatDate, formatSpent, formatTime, plural } from '../lib/format';
import { refreshPayments } from '../lib/payments';
import { useToast } from './Toast';
import { Alert, ErrorState, Spinner } from './ui';

/** Enregistre la nouvelle durée d'une séance ; absent : lecture seule. */
export type Correct = (sessionId: number, input: SessionCorrectionInput) => Promise<unknown>;
/** Enregistre une séance passée ; absent : l'ajout n'est pas proposé. */
export type Add = (input: SessionCreateInput) => Promise<unknown>;

const MAX_HOURS = MAX_SESSION_SECONDS / 3600;
const TOO_LONG = `Une séance dure ${MAX_HOURS} h au plus.`;

/** Envoi d'un formulaire de séance : il se ferme s'il réussit, sinon dit pourquoi. */
function useSubmit(onDone: () => void) {
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);
  const run = async (send: () => Promise<unknown>) => {
    setPending(true);
    setError(undefined);
    try {
      await send();
      onDone();
    } catch (failure) {
      setError((failure as Error).message);
      setPending(false);
    }
  };
  return { error, setError, pending, run };
}

function NumberField({
  label,
  value,
  onChange,
  max,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  max: number;
}) {
  return (
    <label className="block">
      <span className="block text-sm font-semibold">{label}</span>
      <input
        type="number"
        className="input !w-24 !py-1.5"
        min={0}
        max={max}
        required
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}

function ReasonField({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
}) {
  return (
    <label className="block">
      <span className="block text-sm font-semibold">Motif</span>
      <input
        className="input !py-1.5"
        required
        minLength={3}
        maxLength={200}
        placeholder={placeholder}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}

const FORM = 'mt-2 space-y-2 rounded-2xl border border-line bg-surface p-3';

/** Date et heure locales, au format d'un champ « datetime-local ». */
const localInput = (date: Date) =>
  new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);

function AddForm({ timing, add, onDone }: { timing: StudyTiming; add: Add; onDone: () => void }) {
  const [start, setStart] = useState('');
  const [hours, setHours] = useState('1');
  const [minutes, setMinutes] = useState('0');
  const [lessonId, setLessonId] = useState('');
  const [reason, setReason] = useState('');
  const { error, setError, pending, run } = useSubmit(onDone);
  const total = Number(hours) * 3600 + Number(minutes) * 60;
  const from = start ? new Date(start) : null;
  const until = from && total ? new Date(from.getTime() + total * 1000).toISOString() : null;
  const modules = [...new Set(timing.program.map((lesson) => lesson.moduleTitle))];

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (total > MAX_SESSION_SECONDS) return setError(TOO_LONG);
    if (!total) return setError('Une séance dure au moins une minute.');
    void run(() =>
      add({
        startedAt: from!.toISOString(),
        seconds: total,
        lessonId: Number(lessonId),
        reason: reason.trim(),
      }),
    );
  };
  return (
    <form onSubmit={submit} aria-label="Ajouter une séance" className={FORM}>
      <label className="block">
        <span className="block text-sm font-semibold">Date et heure de début</span>
        <input
          type="datetime-local"
          className="input !py-1.5"
          required
          max={localInput(new Date())}
          value={start}
          onChange={(event) => setStart(event.target.value)}
        />
      </label>
      <div className="flex flex-wrap gap-3">
        <NumberField label="Heures" value={hours} onChange={setHours} max={MAX_HOURS} />
        <NumberField label="Minutes" value={minutes} onChange={setMinutes} max={59} />
      </div>
      {until && (
        <p className="text-sm text-muted">
          Fin : {formatDate(until)} à {formatTime(until)}
        </p>
      )}
      <label className="block">
        <span className="block text-sm font-semibold">Leçon travaillée</span>
        <select
          className="input !py-1.5"
          required
          value={lessonId}
          onChange={(event) => setLessonId(event.target.value)}
        >
          <option value="">Choisir une leçon</option>
          {modules.map((module) => (
            <optgroup key={module} label={module}>
              {timing.program
                .filter((lesson) => lesson.moduleTitle === module)
                .map((lesson) => (
                  <option key={lesson.lessonId} value={lesson.lessonId}>
                    {lesson.title}
                  </option>
                ))}
            </optgroup>
          ))}
        </select>
      </label>
      <ReasonField
        value={reason}
        onChange={setReason}
        placeholder="Ex. séance en salle, hors plateforme"
      />
      <p className="text-sm text-muted">
        {timing.completedAt
          ? 'Formation terminée : la séance n’est facturée que si elle a commencé avant la fin.'
          : 'La séance est facturée au tarif du module de la leçon.'}{' '}
        L’apprenant la voit, avec son motif.
      </p>
      {error && <Alert>{error}</Alert>}
      <div className="flex gap-2">
        <button type="submit" className="btn btn-primary btn-sm" disabled={pending}>
          Ajouter la séance
        </button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={onDone}>
          Annuler
        </button>
      </div>
    </form>
  );
}

function CorrectionForm({
  session,
  correct,
  onDone,
}: {
  session: TimedSession;
  correct: Correct;
  onDone: () => void;
}) {
  const [hours, setHours] = useState(String(Math.floor(session.seconds / 3600)));
  const [minutes, setMinutes] = useState(String(Math.floor((session.seconds % 3600) / 60)));
  const [reason, setReason] = useState('');
  const { error, setError, pending, run } = useSubmit(onDone);
  const total = Number(hours) * 3600 + Number(minutes) * 60;
  // La saisie est à la minute : sans changement, les secondes de la séance restent.
  const unchanged = total > 0 && total === session.seconds - (session.seconds % 60);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (total > MAX_SESSION_SECONDS) return setError(TOO_LONG);
    void run(() => correct(session.id, { seconds: total, reason: reason.trim() }));
  };
  return (
    <form onSubmit={submit} aria-label="Modifier la durée de la séance" className={FORM}>
      <div className="flex flex-wrap gap-3">
        <NumberField label="Heures" value={hours} onChange={setHours} max={MAX_HOURS} />
        <NumberField label="Minutes" value={minutes} onChange={setMinutes} max={59} />
      </div>
      <ReasonField
        value={reason}
        onChange={setReason}
        placeholder="Ex. coupure de connexion, pause oubliée"
      />
      <p className="text-sm text-muted">
        Le temps facturé et le montant dû suivent. L’apprenant voit la correction et son motif.
      </p>
      {error && <Alert>{error}</Alert>}
      <div className="flex gap-2">
        <button type="submit" className="btn btn-primary btn-sm" disabled={pending || unchanged}>
          Enregistrer la durée
        </button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={onDone}>
          Annuler
        </button>
      </div>
    </form>
  );
}

/** Chaque séance, avec sa durée ; l'administration peut en ajouter et les corriger. */
function Sessions({ timing, correct, add }: { timing: StudyTiming; correct?: Correct; add?: Add }) {
  const [editing, setEditing] = useState<number | null>(null);
  const [adding, setAdding] = useState(false);
  const { sessions, sessionCount } = timing;
  if (!sessions.length && !add) return null;
  const when = (iso: string) => `${formatDate(iso)} à ${formatTime(iso)}`;
  return (
    <section>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="font-bold">Séances</h3>
          <p className="text-sm text-muted">
            {sessions.length < sessionCount
              ? `Les ${sessions.length} dernières sur ${sessionCount}`
              : plural(sessionCount, 'séance')}
          </p>
        </div>
        {add && !adding && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAdding(true)}>
            <Plus className="size-4" aria-hidden /> Ajouter une séance
          </button>
        )}
      </div>
      {add && adding && <AddForm timing={timing} add={add} onDone={() => setAdding(false)} />}
      <ol aria-label="Séances" className="mt-1 divide-y divide-line">
        {sessions.map((session) => {
          const label = `la séance du ${when(session.startedAt)}`;
          return (
            <li key={session.id} className="py-2">
              <div className="flex items-start justify-between gap-3">
                <span className="min-w-0">
                  <span className="flex flex-wrap items-center gap-x-2 leading-snug">
                    {formatDate(session.startedAt)}, {formatTime(session.startedAt)} –{' '}
                    {formatTime(session.endedAt)}
                    {session.inCall && (
                      <span className="chip !py-0">
                        <Video className="size-3.5" aria-hidden /> Visio
                      </span>
                    )}
                    {session.manual && <span className="chip !py-0">Ajoutée</span>}
                    {session.running && (
                      <span className="chip !bg-emerald-100 !py-0 !text-emerald-800">En cours</span>
                    )}
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-2">
                  <strong className="tabular-nums">{formatSpent(session.seconds)}</strong>
                  {correct && (
                    <button
                      type="button"
                      className="icon-btn !size-8"
                      aria-label={`Modifier la durée de ${label}`}
                      title={
                        session.running
                          ? 'Séance en cours : modifiable une fois terminée'
                          : 'Modifier la durée'
                      }
                      disabled={session.running}
                      aria-expanded={editing === session.id}
                      onClick={() => setEditing(editing === session.id ? null : session.id)}
                    >
                      <Pencil className="size-4" aria-hidden />
                    </button>
                  )}
                </span>
              </div>
              {session.corrections.map((correction, index) => {
                // La plus ancienne entrée d'une séance ajoutée est son ajout.
                const creation = session.manual && index === session.corrections.length - 1;
                return (
                  <p key={correction.id} className="text-sm text-amber-800">
                    {creation ? 'Ajoutée' : 'Corrigée'} le {formatDate(correction.createdAt)}
                    {correction.authorName && ` par ${correction.authorName}`} :{' '}
                    {!creation && `${formatSpent(correction.beforeSeconds)} → `}
                    {formatSpent(correction.afterSeconds)} · {correction.reason}
                  </p>
                );
              })}
              {correct && editing === session.id && !session.running && (
                <CorrectionForm
                  session={session}
                  correct={correct}
                  onDone={() => setEditing(null)}
                />
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** Total, final, séances, cumul par leçon et journal des étapes d'une formation. */
export function TimingReport({
  timing,
  correct,
  add,
}: {
  timing: StudyTiming;
  correct?: Correct;
  add?: Add;
}) {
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

      <Sessions timing={timing} correct={correct} add={add} />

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
  sessionsPath,
  onClose,
}: {
  path: string;
  title: string;
  sessionsPath?: string;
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
  const client = useQueryClient();
  const notify = useToast();
  const save = useMutation({
    mutationFn: ({ run }: { run: () => Promise<StudyTiming>; done: string }) => run(),
    onSuccess: async (timing, { done }) => {
      client.setQueryData(['timing', path], timing);
      notify(done);
      // Le temps facturé paraît sur plusieurs pages.
      await refreshPayments(client);
    },
  });
  const correct: Correct | undefined = sessionsPath
    ? (id, body) =>
        save.mutateAsync({
          run: () => api<StudyTiming>(`${sessionsPath}/${id}`, { method: 'PATCH', body }),
          done: 'Durée enregistrée.',
        })
    : undefined;
  const add: Add | undefined = sessionsPath
    ? (body) =>
        save.mutateAsync({
          run: () => api<StudyTiming>(sessionsPath, { method: 'POST', body }),
          done: 'Séance ajoutée.',
        })
    : undefined;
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
          <TimingReport timing={query.data} correct={correct} add={add} />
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
  sessionsPath,
}: {
  /** Adresse de l'API : celle de l'apprenant ou celle de son formateur. */
  path: string;
  title: string;
  className?: string;
  /** Sur téléphone, l'icône seule (le libellé reste lu par les lecteurs d'écran). */
  compact?: boolean;
  /** Pour l'administration seulement : adresse des séances, à ajouter ou corriger. */
  sessionsPath?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)}>
        <Timer className="size-4" aria-hidden />
        <span className={compact ? 'max-sm:sr-only' : undefined}>Détail du temps</span>
      </button>
      {open && (
        <TimingDialog
          path={path}
          title={title}
          sessionsPath={sessionsPath}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

export const ownTimingPath = (slug: string) => `/learn/${encodeURIComponent(slug)}/timing`;
