import {
  formatAmount,
  PAYMENT_METHOD_LABELS,
  paymentStatus,
  type PaymentDashboard,
} from '@formeo/shared';
import { useQuery } from '@tanstack/react-query';
import { Banknote, CircleAlert, FileClock, PiggyBank, Plus, Undo2 } from 'lucide-react';
import { useState } from 'react';
import { ProfileButton } from '../../components/Profile';
import { MethodBars, MonthlyColumns } from '../../components/PaymentCharts';
import { PaymentBadge, PaymentsDialog, useRevokePayment } from '../../components/PaymentsDialog';
import { SearchField } from '../../components/SearchField';
import { fold, SearchSelect } from '../../components/SearchSelect';
import {
  Avatar,
  EmptyState,
  ErrorState,
  PageBanner,
  SegmentedTabs,
  Spinner,
} from '../../components/ui';
import { api } from '../../lib/api';
import { formatDate, plural } from '../../lib/format';
import { useTitle } from '../../lib/hooks';

type Account = PaymentDashboard['accounts'][number];
type Filter = 'late' | 'open' | 'all';

const matches = (query: string, ...texts: string[]) => {
  const text = fold(texts.join(' '));
  return fold(query)
    .split(/\s+/)
    .every((word) => text.includes(word));
};
const path = (enrollmentId: number) => `/learners/${enrollmentId}/payments`;
const PAGE = 15;

function Tiles({ totals }: { totals: PaymentDashboard['totals'] }) {
  const tiles = [
    {
      label: 'Facturé (temps passé)',
      value: totals.billedAr,
      icon: FileClock,
      detail: plural(totals.accountCount, 'inscription'),
    },
    { label: 'Encaissé', value: totals.paidAr, icon: Banknote, detail: 'règlements actifs' },
    {
      label: 'Impayé',
      value: totals.lateAr,
      icon: CircleAlert,
      detail: `${plural(totals.lateCount, 'inscription')} en retard`,
      alert: totals.lateAr > 0,
    },
    {
      label: 'Avances et trop-perçus',
      value: totals.advanceAr,
      icon: PiggyBank,
      detail: 'payé au-delà du facturé',
    },
  ];
  return (
    <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {tiles.map(({ label, value, icon: Icon, detail, alert }) => (
        <div key={label} className="card flex items-start gap-3 p-4">
          <span
            className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${alert ? 'bg-red-100 text-red-700' : 'bg-brand-100 text-brand-700'}`}
          >
            <Icon className="size-5" aria-hidden />
          </span>
          <div className="min-w-0">
            <dt className="text-sm text-muted">{label}</dt>
            <dd className={`text-2xl font-extrabold ${alert ? 'text-red-700' : ''}`}>
              {formatAmount(value)}
            </dd>
            <dd className="text-xs text-muted">{detail}</dd>
          </div>
        </div>
      ))}
    </dl>
  );
}

function NewPayment({
  accounts,
  onChoose,
}: {
  accounts: Account[];
  onChoose: (account: Account) => void;
}) {
  const [chosen, setChosen] = useState('');
  const account = accounts.find((a) => String(a.enrollmentId) === chosen);
  return (
    <section aria-labelledby="new-payment" className="card space-y-3 p-5">
      <h2 id="new-payment" className="font-bold">
        Enregistrer un règlement
      </h2>
      <div className="flex flex-col gap-3 sm:flex-row">
        <SearchSelect
          className="sm:flex-1"
          aria-label="Apprenant et formation"
          placeholder="Choisir un apprenant et sa formation…"
          value={chosen}
          options={accounts.map((a) => ({
            value: String(a.enrollmentId),
            label: `${a.learnerName} · ${a.courseTitle}${a.billing.lateAr ? ` — à payer ${formatAmount(a.billing.lateAr)}` : ''}`,
          }))}
          onChange={setChosen}
        />
        <button
          type="button"
          className="btn btn-primary"
          disabled={!account}
          onClick={() => account && onChoose(account)}
        >
          <Plus className="size-5" aria-hidden /> Saisir le règlement
        </button>
      </div>
    </section>
  );
}

function Accounts({
  accounts,
  onOpen,
}: {
  accounts: Account[];
  onOpen: (account: Account) => void;
}) {
  const [filter, setFilter] = useState<Filter>('late');
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(PAGE);
  const within = (f: Filter) =>
    accounts.filter((a) => {
      const status = paymentStatus(a.billing);
      return f === 'all' || status === 'LATE' || (f === 'open' && status === 'OPEN');
    });
  const found = within(filter)
    .filter((a) => matches(query, a.learnerName, a.courseTitle))
    // Les plus gros impayés d'abord.
    .sort((a, b) => (b.billing.lateAr ?? 0) - (a.billing.lateAr ?? 0));

  return (
    <section aria-labelledby="accounts" className="card space-y-3 p-5">
      <h2 id="accounts" className="font-bold">
        Comptes des apprenants
      </h2>
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <SegmentedTabs
          label="Situation"
          value={filter}
          options={[
            { value: 'late', label: `Impayés (${within('late').length})` },
            { value: 'open', label: `Non soldés (${within('open').length})` },
            { value: 'all', label: `Tous (${accounts.length})` },
          ]}
          onChange={(next) => {
            setFilter(next);
            setLimit(PAGE);
          }}
        />
        <SearchField
          label="Rechercher un compte"
          placeholder="Apprenant ou formation…"
          value={query}
          onChange={setQuery}
          className="lg:w-72"
        />
      </div>
      {found.length ? (
        <ul aria-label="Comptes" className="divide-y divide-line">
          {found.slice(0, limit).map((a) => (
            <li key={a.enrollmentId} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
              <ProfileButton userId={a.userId} name={a.learnerName} className="rounded-full">
                <Avatar name={a.learnerName} src={a.avatarUrl} />
              </ProfileButton>
              <div className="min-w-48 flex-1">
                <p className="font-bold">
                  <ProfileButton userId={a.userId} name={a.learnerName}>
                    {a.learnerName}
                  </ProfileButton>
                </p>
                <p className="text-sm text-muted">
                  {a.courseTitle}
                  {a.lastPaidOn && ` · dernier règlement le ${formatDate(a.lastPaidOn)}`}
                </p>
              </div>
              <dl className="grid grid-cols-3 gap-x-4 text-right text-sm tabular-nums">
                {(
                  [
                    ['Facturé', a.billing.billedAr],
                    ['Payé', a.billing.paidAr],
                    ['À payer', a.billing.lateAr],
                  ] as const
                ).map(([label, value]) => (
                  <div key={label} className="min-w-20">
                    <dt className="text-xs text-muted">{label}</dt>
                    <dd
                      className={`font-bold ${label === 'À payer' && value ? 'text-red-700' : ''}`}
                    >
                      {value === null ? '—' : formatAmount(value)}
                    </dd>
                  </div>
                ))}
              </dl>
              <PaymentBadge billing={a.billing} />
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => onOpen(a)}>
                Ouvrir<span className="sr-only"> le compte de {a.learnerName}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="py-6 text-center text-muted">Aucun compte dans cette liste.</p>
      )}
      {found.length > limit && (
        <button
          type="button"
          className="btn btn-ghost w-full"
          onClick={() => setLimit(limit + PAGE)}
        >
          Voir plus ({found.length - limit})
        </button>
      )}
    </section>
  );
}

function History({ records }: { records: PaymentDashboard['records'] }) {
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(PAGE);
  const revoke = useRevokePayment();
  const found = records.filter((r) =>
    matches(
      query,
      r.learnerName,
      r.courseTitle,
      r.reference,
      r.moduleTitle ?? '',
      PAYMENT_METHOD_LABELS[r.method],
    ),
  );
  return (
    <section aria-labelledby="history" className="card space-y-3 p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 id="history" className="font-bold">
          Derniers règlements
        </h2>
        <SearchField
          label="Rechercher un règlement"
          placeholder="Nom, référence, moyen…"
          value={query}
          onChange={setQuery}
          className="sm:w-72"
        />
      </div>
      {found.length ? (
        <ol aria-label="Règlements" className="divide-y divide-line">
          {found.slice(0, limit).map((r) => (
            <li key={r.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
              <div className={`min-w-56 flex-1 ${r.cancelledAt ? 'text-muted line-through' : ''}`}>
                <p>
                  <strong>{formatAmount(r.amountAr)}</strong> · {r.learnerName}
                </p>
                <p className="text-sm text-muted">
                  {formatDate(r.paidOn)} · {PAYMENT_METHOD_LABELS[r.method]}
                  {r.reference && ` · ${r.reference}`} · {r.courseTitle}
                  {r.moduleTitle && ` · ${r.moduleTitle}`} · saisi par {r.recordedBy}
                </p>
              </div>
              {r.cancelledAt ? (
                <span className="chip">Annulé</span>
              ) : (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm text-red-700"
                  onClick={() => void revoke(path(r.enrollmentId), r)}
                >
                  <Undo2 className="size-4" aria-hidden /> Annuler
                  <span className="sr-only">
                    {' '}
                    le règlement de {formatAmount(r.amountAr)} de {r.learnerName}
                  </span>
                </button>
              )}
            </li>
          ))}
        </ol>
      ) : (
        <p className="py-6 text-center text-muted">Aucun règlement.</p>
      )}
      {found.length > limit && (
        <button
          type="button"
          className="btn btn-ghost w-full"
          onClick={() => setLimit(limit + PAGE)}
        >
          Voir plus ({found.length - limit})
        </button>
      )}
    </section>
  );
}

/** Suivi des règlements des apprenants : vue d'ensemble, saisie et historique. */
export function PaymentsPage() {
  useTitle('Règlements des apprenants');
  const [open, setOpen] = useState<{ account: Account; pay: boolean } | null>(null);
  const query = useQuery({
    queryKey: ['payments-dashboard'],
    queryFn: () => api<PaymentDashboard>('/payments/dashboard'),
    // Le temps facturé avance pendant les séances.
    refetchInterval: 30_000,
    refetchOnMount: 'always',
  });
  if (query.isPending) return <Spinner />;
  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  const { totals, months, methods, accounts, records } = query.data;

  return (
    <>
      <PageBanner
        title="Règlements des apprenants"
        subtitle="Le temps facturé, ce qui a été encaissé et ce qui reste dû."
      />
      <div className="container-page max-w-6xl space-y-5 py-8">
        {accounts.length ? (
          <>
            <Tiles totals={totals} />
            {totals.unpricedCount > 0 && (
              <p className="text-sm text-amber-800">
                {plural(totals.unpricedCount, 'inscription')} sans montant : un module travaillé n’a
                pas de tarif.
              </p>
            )}
            <NewPayment
              accounts={accounts}
              onChoose={(account) => setOpen({ account, pay: true })}
            />
            <div className="grid gap-5 lg:grid-cols-[3fr_2fr]">
              <MonthlyColumns months={months} />
              <MethodBars methods={methods} />
            </div>
            <Accounts accounts={accounts} onOpen={(account) => setOpen({ account, pay: false })} />
            <History records={records} />
          </>
        ) : (
          <EmptyState title="Aucun apprenant inscrit pour l’instant" />
        )}
      </div>
      {open && (
        <PaymentsDialog
          path={path(open.account.enrollmentId)}
          title={`${open.account.learnerName} · ${open.account.courseTitle}`}
          canRecord
          startPaying={open.pay}
          onClose={() => setOpen(null)}
        />
      )}
    </>
  );
}
