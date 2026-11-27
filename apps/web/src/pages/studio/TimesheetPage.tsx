import {
  LEVEL_LABELS,
  manualEntrySchema,
  MAX_SESSION_SECONDS,
  rateSchema,
  type Statement,
  type Timesheet,
} from '@formeo/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Play, Plus, Send, Square, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useConfirm } from '../../components/ConfirmDialog';
import { SearchSelect } from '../../components/SearchSelect';
import { SourceBadge, StatementCard } from '../../components/StatementCard';
import { useToast } from '../../components/Toast';
import { Alert, ErrorState, Field, PageBanner, Spinner } from '../../components/ui';
import { api, ApiError } from '../../lib/api';
import { formatAr, formatClock, formatDate, formatTime, formatWorked } from '../../lib/format';
import { useTitle } from '../../lib/hooks';
import { useElapsed, useStatements, useTimesheet } from '../../lib/timesheet';
import { invalidateContent } from './hooks';

/** Action qui renvoie la feuille d'heures à jour. */
function useTimesheetAction<T>(fn: (input: T) => Promise<Timesheet>, success?: string) {
  const client = useQueryClient();
  const notify = useToast();
  return useMutation({
    mutationFn: fn,
    onSuccess: (sheet) => {
      client.setQueryData(['timesheet'], sheet);
      if (success) notify(success);
    },
    // L'état affiché était peut-être dépassé (autre onglet, autre appareil).
    onError: () => client.invalidateQueries({ queryKey: ['timesheet'] }),
  });
}

function CourseSelect({
  courses,
  value,
  onChange,
}: {
  courses: Timesheet['courses'];
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <Field label="Formation animée">
      {(p) => (
        <SearchSelect
          {...p}
          value={value}
          options={[
            { value: '', label: 'Sans formation précise' },
            ...courses.map((course) => ({
              value: String(course.id),
              label: `${course.title} (${LEVEL_LABELS[course.level]})`,
            })),
          ]}
          onChange={onChange}
        />
      )}
    </Field>
  );
}

function RateCard({ rate }: { rate: number | null }) {
  const [editing, setEditing] = useState(rate === null);
  const [value, setValue] = useState(rate === null ? '' : String(rate));
  const [error, setError] = useState<string>();
  const save = useTimesheetAction(
    (hourlyRateAr: number) =>
      api<Timesheet>('/timesheet/rate', { method: 'PUT', body: { hourlyRateAr } }),
    'Taux horaire enregistré.',
  );
  const client = useQueryClient();
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const result = rateSchema.safeParse({ hourlyRateAr: value.trim() ? Number(value) : undefined });
    if (!result.success) return setError(result.error.issues[0]?.message);
    setError(undefined);
    save.mutate(result.data.hourlyRateAr, {
      onSuccess: () => {
        setEditing(false);
        // Le tarif sert aussi de prix par défaut aux modules des formations.
        void invalidateContent(client);
      },
    });
  };

  return (
    <section aria-label="Taux horaire" className="card space-y-3 p-5">
      <h2 className="font-bold">Mon taux horaire</h2>
      <p className="text-sm text-muted">
        C’est aussi le tarif par défaut, par participant, des modules sans tarif dans vos
        formations.
      </p>
      {editing ? (
        <form onSubmit={submit} noValidate className="space-y-3">
          <Field
            label="Montant par heure (Ar)"
            error={error}
            hint="Il s’applique aux prochaines sessions."
          >
            {(p) => (
              <input
                {...p}
                className="input"
                type="number"
                inputMode="numeric"
                step={500}
                value={value}
                onChange={(e) => setValue(e.target.value)}
              />
            )}
          </Field>
          {save.isError && <Alert>{save.error.message}</Alert>}
          <div className="flex gap-2">
            <button type="submit" className="btn btn-primary" disabled={save.isPending}>
              Enregistrer le taux
            </button>
            {rate !== null && (
              <button type="button" className="btn btn-ghost" onClick={() => setEditing(false)}>
                Annuler
              </button>
            )}
          </div>
        </form>
      ) : (
        <div className="flex items-center justify-between gap-3">
          <p className="text-2xl font-bold">
            {formatAr(rate!)} <span className="text-base font-normal text-muted">/ heure</span>
          </p>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setEditing(true)}
          >
            Modifier
          </button>
        </div>
      )}
    </section>
  );
}

function Timer({ sheet, receivedAt }: { sheet: Timesheet; receivedAt: number }) {
  const [courseId, setCourseId] = useState('');
  const [note, setNote] = useState('');
  const client = useQueryClient();
  const notify = useToast();
  const confirm = useConfirm();
  const { running } = sheet;
  const seconds = useElapsed(running?.startedAt, sheet.serverNow, receivedAt);

  const start = useTimesheetAction(
    () =>
      api<Timesheet>('/timesheet/timer/start', {
        method: 'POST',
        body: { courseId: courseId ? Number(courseId) : null, note },
      }),
    'Chronomètre lancé.',
  );
  const stop = useMutation({
    mutationFn: () =>
      api<{ outcome: 'saved' | 'capped' | 'discarded'; timesheet: Timesheet }>(
        '/timesheet/timer/stop',
        { method: 'POST' },
      ),
    onSuccess: ({ outcome, timesheet }) => {
      client.setQueryData(['timesheet'], timesheet);
      setNote('');
      if (outcome === 'discarded') notify('Moins d’une minute : session non enregistrée.', 'info');
      else if (outcome === 'capped') notify('Session limitée à 12 heures : vérifiez-la.', 'info');
      else notify('Session enregistrée.');
    },
    onError: () => client.invalidateQueries({ queryKey: ['timesheet'] }),
  });
  const cancel = useTimesheetAction(
    (id: number) => api<Timesheet>(`/timesheet/entries/${id}`, { method: 'DELETE' }),
    'Chronomètre annulé.',
  );
  const askCancel = async (id: number) => {
    const accepted = await confirm({
      title: 'Annuler le chronomètre ?',
      message: 'Le temps écoulé ne sera pas enregistré.',
      confirmLabel: 'Ne pas enregistrer',
    });
    if (accepted) cancel.mutate(id);
  };
  const error = start.error ?? stop.error ?? cancel.error;

  return (
    <section
      aria-label="Chronomètre"
      className={`card space-y-4 p-6 ${running ? 'border-red-300' : ''}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold">Chronomètre</h2>
          <p className="text-muted">
            {running
              ? `Démarré à ${formatTime(running.startedAt)} · ${running.courseTitle ?? 'sans formation précise'}${running.note ? ` · ${running.note}` : ''}`
              : 'Lancez-le au début de la séance, arrêtez-le à la fin.'}
          </p>
        </div>
        <p
          role="timer"
          aria-label="Temps écoulé"
          className={`font-mono text-5xl font-bold tabular-nums ${running ? 'text-ink' : 'text-brand-300'}`}
        >
          {formatClock(seconds)}
        </p>
      </div>

      {running ? (
        <>
          <p className="font-semibold">
            Montant en cours : {formatAr(Math.round((seconds * running.rateAr) / 3600))}
          </p>
          {seconds >= MAX_SESSION_SECONDS && (
            <Alert>La durée maximale de 12 heures est atteinte : arrêtez le chronomètre.</Alert>
          )}
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              className="btn btn-danger-solid btn-lg"
              disabled={stop.isPending}
              onClick={() => stop.mutate()}
            >
              <Square className="size-4 fill-current" aria-hidden /> Arrêter
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => askCancel(running.id)}>
              Annuler
            </button>
          </div>
        </>
      ) : (
        <form
          className="grid gap-4 sm:grid-cols-2"
          onSubmit={(event) => {
            event.preventDefault();
            start.mutate(undefined);
          }}
        >
          <CourseSelect courses={sheet.courses} value={courseId} onChange={setCourseId} />
          <Field label="Note (facultatif)">
            {(p) => (
              <input
                {...p}
                className="input"
                maxLength={200}
                placeholder="Ex. : groupe du samedi"
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            )}
          </Field>
          <div className="sm:col-span-2">
            <button
              type="submit"
              className="btn btn-primary btn-lg"
              disabled={sheet.hourlyRateAr === null || start.isPending}
            >
              <Play className="size-4 fill-current" aria-hidden /> Démarrer
            </button>
            {sheet.hourlyRateAr === null && (
              <p className="mt-2 text-sm text-muted">Enregistrez d’abord votre taux horaire.</p>
            )}
          </div>
        </form>
      )}
      {error && <Alert>{error.message}</Alert>}
    </section>
  );
}

const today = () => {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
};

function ManualEntry({ sheet }: { sheet: Timesheet }) {
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState({
    date: today(),
    start: '',
    end: '',
    courseId: '',
    note: '',
  });
  const [error, setError] = useState<string>();
  const set = (patch: Partial<typeof values>) => setValues({ ...values, ...patch });
  const add = useTimesheetAction(
    (body: unknown) => api<Timesheet>('/timesheet/entries', { method: 'POST', body }),
    'Session ajoutée.',
  );

  if (!open) {
    return (
      <button
        type="button"
        className="btn btn-secondary"
        disabled={sheet.hourlyRateAr === null}
        onClick={() => setOpen(true)}
      >
        <Plus className="size-4" aria-hidden /> Ajouter une session passée
      </button>
    );
  }

  const submit = (event: FormEvent) => {
    event.preventDefault();
    // Les heures saisies sont celles du poste ; l'API les reçoit avec leur fuseau.
    const instant = (time: string) => {
      const date = new Date(`${values.date}T${time}`);
      return Number.isNaN(date.getTime()) ? '' : date.toISOString();
    };
    const body = {
      courseId: values.courseId ? Number(values.courseId) : null,
      note: values.note,
      startedAt: instant(values.start),
      endedAt: instant(values.end),
    };
    if (!manualEntrySchema.safeParse(body).success) {
      return setError('Indiquez la date, l’heure de début et l’heure de fin.');
    }
    setError(undefined);
    add.mutate(body, {
      onSuccess: () => {
        setOpen(false);
        set({ start: '', end: '', note: '' });
      },
    });
  };
  const message = error ?? (add.error instanceof ApiError ? add.error.message : undefined);

  return (
    <form onSubmit={submit} noValidate className="card animate-slide-down space-y-4 p-6">
      <div>
        <h2 className="text-xl font-bold">Ajouter une session passée</h2>
        <p className="text-muted">Elle sera signalée comme saisie manuelle sur le relevé.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Date">
          {(p) => (
            <input
              {...p}
              className="input"
              type="date"
              max={today()}
              value={values.date}
              onChange={(e) => set({ date: e.target.value })}
            />
          )}
        </Field>
        <Field label="Début">
          {(p) => (
            <input
              {...p}
              className="input"
              type="time"
              value={values.start}
              onChange={(e) => set({ start: e.target.value })}
            />
          )}
        </Field>
        <Field label="Fin">
          {(p) => (
            <input
              {...p}
              className="input"
              type="time"
              value={values.end}
              onChange={(e) => set({ end: e.target.value })}
            />
          )}
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <CourseSelect
          courses={sheet.courses}
          value={values.courseId}
          onChange={(courseId) => set({ courseId })}
        />
        <Field label="Note (facultatif)">
          {(p) => (
            <input
              {...p}
              className="input"
              maxLength={200}
              value={values.note}
              onChange={(e) => set({ note: e.target.value })}
            />
          )}
        </Field>
      </div>
      {message && <Alert>{message}</Alert>}
      <div className="flex gap-3">
        <button type="submit" className="btn btn-primary" disabled={add.isPending}>
          Ajouter la session
        </button>
        <button type="button" className="btn btn-ghost" onClick={() => setOpen(false)}>
          Fermer
        </button>
      </div>
    </form>
  );
}

function Pending({ sheet }: { sheet: Timesheet }) {
  const client = useQueryClient();
  const notify = useToast();
  const confirm = useConfirm();
  const remove = useTimesheetAction(
    (id: number) => api<Timesheet>(`/timesheet/entries/${id}`, { method: 'DELETE' }),
    'Session supprimée.',
  );
  const send = useMutation({
    mutationFn: () =>
      api<{ items: Statement[] }>('/timesheet/statements', {
        method: 'POST',
        body: { entryIds: sheet.entries.map((e) => e.id), expectedTotalAr: sheet.totalAr },
      }),
    onSuccess: ({ items }) => {
      client.setQueryData(['statements'], items);
      notify('Relevé envoyé à l’administration.');
    },
    onSettled: () => client.invalidateQueries({ queryKey: ['timesheet'] }),
  });

  const askRemove = async (id: number) => {
    const accepted = await confirm({
      title: 'Supprimer cette session ?',
      message: 'Elle ne sera pas payée.',
      confirmLabel: 'Supprimer',
    });
    if (accepted) remove.mutate(id);
  };
  const askSend = async () => {
    const accepted = await confirm({
      title: 'Confirmer le montant ?',
      message: `Vous envoyez ${formatWorked(sheet.totalSeconds)} pour un montant de ${formatAr(sheet.totalAr)}. Les sessions ne seront plus modifiables.`,
      confirmLabel: 'Confirmer et envoyer',
      tone: 'send',
    });
    if (accepted) send.mutate();
  };

  return (
    <section aria-label="Sessions à envoyer" className="card">
      <h2 className="border-b border-line px-6 py-4 text-xl font-bold">Sessions à envoyer</h2>
      {sheet.entries.length === 0 ? (
        <p className="px-6 py-8 text-center text-muted">Aucune session en attente.</p>
      ) : (
        <>
          <ul className="divide-y divide-line">
            {sheet.entries.map((entry) => (
              <li key={entry.id} className="flex flex-wrap items-center gap-x-5 gap-y-2 px-6 py-3">
                <div className="w-40">
                  <p className="font-semibold">{formatDate(entry.startedAt)}</p>
                  <p className="text-sm text-muted">
                    {formatTime(entry.startedAt)} – {formatTime(entry.endedAt!)}
                  </p>
                </div>
                <div className="min-w-44 flex-1">
                  <p>{entry.courseTitle ?? 'Sans formation précise'}</p>
                  <p className="flex flex-wrap items-center gap-2 text-sm text-muted">
                    <SourceBadge source={entry.source} />
                    {entry.note}
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-bold">{formatAr(entry.amountAr)}</p>
                  <p className="text-sm text-muted">
                    {formatWorked(entry.seconds)} à {formatAr(entry.rateAr)}/h
                  </p>
                </div>
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={`Supprimer la session du ${formatDate(entry.startedAt)} à ${formatTime(entry.startedAt)}`}
                  onClick={() => askRemove(entry.id)}
                >
                  <Trash2 className="size-4" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-line bg-surface px-6 py-4">
            <p>
              <span className="text-muted">Total · {formatWorked(sheet.totalSeconds)}</span>
              <span className="block text-2xl font-bold">{formatAr(sheet.totalAr)}</span>
            </p>
            <button
              type="button"
              className="btn btn-primary btn-lg"
              disabled={send.isPending}
              onClick={askSend}
            >
              <Send className="size-4" aria-hidden /> Envoyer le relevé
            </button>
          </div>
        </>
      )}
      {(remove.error ?? send.error) && (
        <div className="p-4">
          <Alert>{(remove.error ?? send.error)!.message}</Alert>
        </div>
      )}
    </section>
  );
}

function Statements() {
  const query = useStatements();
  const client = useQueryClient();
  const notify = useToast();
  const received = useMutation({
    mutationFn: (id: number) =>
      api<{ items: Statement[] }>(`/timesheet/statements/${id}/received`, { method: 'POST' }),
    onSuccess: ({ items }) => {
      client.setQueryData(['statements'], items);
      notify('Paiement confirmé.');
    },
    onError: () => client.invalidateQueries({ queryKey: ['statements'] }),
  });

  return (
    <section className="space-y-4">
      <h2 className="text-xl font-bold">Mes relevés</h2>
      {received.isError && <Alert>{received.error.message}</Alert>}
      {query.isPending ? (
        <Spinner />
      ) : query.isError ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      ) : query.data.length === 0 ? (
        <p className="text-muted">Vos relevés envoyés apparaîtront ici.</p>
      ) : (
        query.data.map((statement) => (
          <StatementCard key={statement.id} statement={statement}>
            {statement.status === 'PAID' && (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p>Avez-vous reçu {formatAr(statement.totalAr)} ?</p>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={received.isPending}
                  onClick={() => received.mutate(statement.id)}
                >
                  Confirmer la réception
                </button>
              </div>
            )}
          </StatementCard>
        ))
      )}
    </section>
  );
}

export function TimesheetPage() {
  useTitle('Mes heures');
  const query = useTimesheet();
  if (query.isPending) return <Spinner />;
  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  const sheet = query.data;

  return (
    <>
      <PageBanner
        title="Mes heures"
        subtitle="Chronométrez vos séances, puis envoyez votre relevé pour paiement."
      />
      <div className="container-page grid gap-6 py-8 lg:grid-cols-[minmax(0,1fr)_320px]">
        <aside className="space-y-5 self-start lg:order-last lg:sticky lg:top-24">
          <RateCard rate={sheet.hourlyRateAr} />
          <section className="card p-5">
            <h2 className="mb-3 font-bold">Jusqu’au paiement</h2>
            <ol className="list-decimal space-y-2 pl-5 text-sm">
              <li>Chronométrez ou saisissez vos séances.</li>
              <li>Confirmez le montant et envoyez le relevé.</li>
              <li>L’administration effectue le paiement.</li>
              <li>Confirmez la réception.</li>
            </ol>
          </section>
        </aside>
        <div className="space-y-6">
          <Timer sheet={sheet} receivedAt={query.dataUpdatedAt} />
          <ManualEntry sheet={sheet} />
          <Pending sheet={sheet} />
          <Statements />
        </div>
      </div>
    </>
  );
}
