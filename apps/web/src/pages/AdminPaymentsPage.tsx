import {
  PAYMENT_METHOD_LABELS,
  PAYMENT_METHODS,
  rejectSchema,
  type PaymentMethod,
  type Statement,
} from '@formeo/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { StatementCard } from '../components/StatementCard';
import { useToast } from '../components/Toast';
import {
  Alert,
  EmptyState,
  ErrorState,
  Field,
  PageBanner,
  SegmentedTabs,
  Spinner,
} from '../components/ui';
import { SearchSelect } from '../components/SearchSelect';
import { api } from '../lib/api';
import { formatAr } from '../lib/format';
import { useMe, useTitle } from '../lib/hooks';

function Decision({ statement }: { statement: Statement }) {
  const client = useQueryClient();
  const notify = useToast();
  const [mode, setMode] = useState<'idle' | 'pay' | 'reject'>('idle');
  const [method, setMethod] = useState<PaymentMethod | ''>('');
  const [reference, setReference] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string>();

  const decide = useMutation({
    mutationFn: ({ action, body }: { action: 'pay' | 'reject'; body: unknown }) =>
      api<{ items: Statement[] }>(`/admin/statements/${statement.id}/${action}`, {
        method: 'POST',
        body,
      }),
    onSuccess: ({ items }, { action }) => {
      client.setQueryData(['admin-statements'], items);
      notify(action === 'pay' ? 'Paiement enregistré.' : 'Relevé refusé.');
    },
    onError: () => client.invalidateQueries({ queryKey: ['admin-statements'] }),
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setError(undefined);
    if (mode === 'pay') {
      if (!method) return setError('Choisissez un moyen de paiement.');
      decide.mutate({ action: 'pay', body: { method, reference } });
    } else {
      if (!rejectSchema.safeParse({ reason }).success)
        return setError('Précisez le motif du refus.');
      decide.mutate({ action: 'reject', body: { reason } });
    }
  };

  if (mode === 'idle') {
    return (
      <div className="flex flex-wrap gap-3">
        <button type="button" className="btn btn-primary" onClick={() => setMode('pay')}>
          Régler ce relevé
        </button>
        <button type="button" className="btn btn-danger" onClick={() => setMode('reject')}>
          Refuser
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={submit} noValidate className="animate-slide-down space-y-4">
      {mode === 'pay' ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Moyen de paiement">
            {(p) => (
              <SearchSelect
                {...p}
                value={method}
                options={PAYMENT_METHODS.map((m) => ({
                  value: m,
                  label: PAYMENT_METHOD_LABELS[m],
                }))}
                onChange={(value) => setMethod(value as PaymentMethod)}
              />
            )}
          </Field>
          <Field label="Référence (facultatif)">
            {(p) => (
              <input
                {...p}
                className="input"
                maxLength={100}
                placeholder="N° de transaction, reçu…"
                value={reference}
                onChange={(e) => setReference(e.target.value)}
              />
            )}
          </Field>
        </div>
      ) : (
        <Field label="Motif du refus" hint="Le formateur le verra et pourra corriger ses sessions.">
          {(p) => (
            <input
              {...p}
              className="input"
              maxLength={500}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          )}
        </Field>
      )}
      {(error ?? decide.error) && <Alert>{error ?? decide.error!.message}</Alert>}
      <div className="flex flex-wrap gap-3">
        <button
          type="submit"
          className={`btn ${mode === 'pay' ? 'btn-primary' : 'btn-danger-solid'}`}
          disabled={decide.isPending}
        >
          {mode === 'pay'
            ? `Confirmer le paiement de ${formatAr(statement.totalAr)}`
            : 'Confirmer le refus'}
        </button>
        <button type="button" className="btn btn-ghost" onClick={() => setMode('idle')}>
          Annuler
        </button>
      </div>
    </form>
  );
}

type Filter = 'due' | 'paid' | 'rejected';

export function AdminPaymentsPage() {
  useTitle('Paiements');
  const me = useMe();
  const [filter, setFilter] = useState<Filter>('due');
  const query = useQuery({
    queryKey: ['admin-statements'],
    queryFn: async () => (await api<{ items: Statement[] }>('/admin/statements')).items,
    refetchOnWindowFocus: true,
  });
  if (query.isPending) return <Spinner />;
  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;

  const groups: Record<Filter, Statement[]> = {
    due: query.data.filter((s) => s.status === 'SUBMITTED'),
    paid: query.data.filter((s) => s.status === 'PAID' || s.status === 'RECEIVED'),
    rejected: query.data.filter((s) => s.status === 'REJECTED'),
  };
  const due = groups.due.reduce((total, s) => total + s.totalAr, 0);

  return (
    <>
      <PageBanner
        title="Paiements des formateurs"
        subtitle="Vérifiez les heures déclarées puis enregistrez le règlement."
      >
        <p className="card px-5 py-3 text-right text-ink">
          <span className="block text-sm text-muted">Reste à payer</span>
          <span className="text-2xl font-bold">{formatAr(due)}</span>
        </p>
      </PageBanner>
      <div className="container-page max-w-5xl space-y-5 py-8">
        <SegmentedTabs
          label="Filtrer les relevés"
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'due', label: `À payer (${groups.due.length})` },
            { value: 'paid', label: `Payés (${groups.paid.length})` },
            { value: 'rejected', label: `Refusés (${groups.rejected.length})` },
          ]}
          className="w-full sm:w-fit"
        />
        {groups[filter].length === 0 ? (
          <EmptyState title="Aucun relevé dans cette liste" />
        ) : (
          groups[filter].map((statement) => (
            <StatementCard key={statement.id} statement={statement} showInstructor>
              {statement.status !== 'SUBMITTED' ? null : statement.instructor.id === me.data?.id ? (
                <p className="text-muted">
                  Un autre administrateur doit traiter votre propre relevé.
                </p>
              ) : (
                <Decision statement={statement} />
              )}
            </StatementCard>
          ))
        )}
      </div>
    </>
  );
}
