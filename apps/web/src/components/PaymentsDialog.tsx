import {
  formatAmount,
  learnerPaymentSchema,
  MODULE_PAYMENT_LABELS,
  PAYMENT_METHOD_LABELS,
  PAYMENT_METHODS,
  PAYMENT_STATUS_LABELS,
  paymentStatus,
  type Billing,
  type ModuleBalance,
  type PaymentAccount,
  type PaymentMethod,
  type PaymentRecord,
} from '@formeo/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Banknote, TrendingDown, TrendingUp, Undo2, X } from 'lucide-react';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { api, ApiError } from '../lib/api';
import { formatDate, formatDuration, formatSpent } from '../lib/format';
import { refreshPayments } from '../lib/payments';
import { useConfirm } from './ConfirmDialog';
import { SearchSelect } from './SearchSelect';
import { useToast } from './Toast';
import { Alert, ErrorState, Field, Spinner } from './ui';

const tones = {
  LATE: 'bg-red-100 text-red-800',
  OPEN: 'bg-brand-100 text-brand-800',
  PAID: 'bg-emerald-100 text-emerald-800',
  UNPRICED: 'bg-slate-100 text-slate-700',
  UNPAID: 'bg-red-100 text-red-800',
  PARTIAL: 'bg-amber-100 text-amber-900',
  ADVANCE: 'bg-brand-100 text-brand-800',
  NONE: 'bg-slate-100 text-slate-700',
};
const chip = 'inline-block rounded-full px-2.5 py-0.5 text-xs font-bold whitespace-nowrap';
const money = (amount: number | null) => (amount === null ? 'Non défini' : formatAmount(amount));

/** Situation d'une inscription en un mot. */
export function PaymentBadge({ billing }: { billing: Billing }) {
  const status = paymentStatus(billing);
  return <span className={`${chip} ${tones[status]}`}>{PAYMENT_STATUS_LABELS[status]}</span>;
}

/** Écart entre le facturé et l'estimation : « + » au-delà, « − » en deçà. */
function Gap({ amount }: { amount: number }) {
  const more = amount > 0;
  const Icon = more ? TrendingUp : TrendingDown;
  return (
    <span
      className={`${chip} inline-flex items-center gap-1 ${more ? 'bg-amber-100 text-amber-900' : 'bg-emerald-100 text-emerald-800'}`}
    >
      <Icon className="size-3.5" aria-hidden />
      {more ? '+' : '−'}
      {formatAmount(Math.abs(amount))}
    </span>
  );
}

/** Ce que le montant facturé veut dire par rapport à l'estimation. */
function comparison({ totalAr, billedAr, completed }: Billing): string {
  if (billedAr === null) return 'Un module travaillé n’a pas encore de tarif.';
  if (totalAr === null) return 'Le prix de cette formation n’a pas d’estimation complète.';
  const gap = billedAr - totalAr;
  if (completed) {
    return gap
      ? `Formation terminée : ${formatAmount(Math.abs(gap))} de ${gap > 0 ? 'plus' : 'moins'} que l’estimation.`
      : 'Formation terminée au montant estimé.';
  }
  return gap > 0
    ? `Estimation dépassée de ${formatAmount(gap)}.`
    : `Encore ${formatAmount(-gap)} avant d’atteindre l’estimation.`;
}

/** Temps passé rapporté à la durée prévue. */
function TimeMeter({ billing }: { billing: Billing }) {
  const planned = billing.totalMinutes * 60;
  const share = planned ? (billing.billedSeconds / planned) * 100 : 0;
  const text = `${formatSpent(billing.billedSeconds)} passées sur ${formatDuration(billing.totalMinutes)} prévues`;
  return (
    <div className="space-y-1">
      <div
        role="meter"
        aria-label="Temps passé par rapport au temps prévu"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.min(100, Math.round(share))}
        aria-valuetext={text}
        className="h-2.5 overflow-hidden rounded-full bg-brand-100"
      >
        <div
          className={`h-full rounded-full ${share > 100 ? 'bg-amber-500' : 'bg-brand-600'}`}
          style={{ width: `${Math.min(100, Math.max(share, share ? 1 : 0))}%` }}
        />
      </div>
      <p className="text-sm text-muted">{text}</p>
    </div>
  );
}

const today = () => {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
};

function PaymentForm({
  account,
  module,
  pending,
  error,
  onSubmit,
  onCancel,
}: {
  account: PaymentAccount;
  /** Null : toute la formation. */
  module: ModuleBalance | null;
  pending: boolean;
  error: Error | null;
  onSubmit: (body: object) => void;
  onCancel: () => void;
}) {
  // Proposé : ce qui est facturé et impayé, sinon ce qui peut encore être versé.
  const owed = module
    ? Math.max(0, (module.billedAr ?? 0) - module.paidAr)
    : account.billing.lateAr;
  const [values, setValues] = useState({
    amountAr: String(owed || (module ? module.payableAr : account.payableAr) || ''),
    method: 'CASH' as PaymentMethod,
    reference: '',
    paidOn: today(),
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const body = {
      ...values,
      amountAr: Number(values.amountAr),
      moduleId: module?.moduleId ?? null,
    };
    const result = learnerPaymentSchema.safeParse(body);
    const found: Record<string, string> = {};
    for (const issue of result.error?.issues ?? []) {
      found[issue.path.join('.')] ??= issue.message;
    }
    setErrors(found);
    if (result.success) onSubmit(body);
  };
  const shown = { ...(error instanceof ApiError ? error.fields : {}), ...errors };

  return (
    <form
      onSubmit={submit}
      noValidate
      aria-label="Enregistrer un règlement"
      className="animate-slide-down space-y-3 rounded-2xl border-2 border-brand-300 bg-brand-50 p-4"
    >
      <p className="font-bold">Règlement reçu · {module ? module.title : 'toute la formation'}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Montant (Ar)" error={shown.amountAr}>
          {(p) => (
            <input
              {...p}
              autoFocus
              className="input"
              type="number"
              inputMode="numeric"
              min={0}
              step={1}
              value={values.amountAr}
              onChange={(e) => setValues({ ...values, amountAr: e.target.value })}
            />
          )}
        </Field>
        <Field label="Date" error={shown.paidOn}>
          {(p) => (
            <input
              {...p}
              className="input"
              type="date"
              max={today()}
              value={values.paidOn}
              onChange={(e) => setValues({ ...values, paidOn: e.target.value })}
            />
          )}
        </Field>
        <Field label="Moyen" error={shown.method}>
          {(p) => (
            <SearchSelect
              {...p}
              value={values.method}
              options={PAYMENT_METHODS.map((m) => ({ value: m, label: PAYMENT_METHOD_LABELS[m] }))}
              onChange={(method) => setValues({ ...values, method: method as PaymentMethod })}
            />
          )}
        </Field>
        <Field label="Référence (facultatif)" error={shown.reference}>
          {(p) => (
            <input
              {...p}
              className="input"
              maxLength={100}
              value={values.reference}
              onChange={(e) => setValues({ ...values, reference: e.target.value })}
            />
          )}
        </Field>
      </div>
      {error && <Alert>{error.message}</Alert>}
      <div className="flex flex-wrap gap-2">
        <button type="submit" className="btn btn-primary" disabled={pending}>
          Enregistrer le règlement
        </button>
        <button type="button" className="btn btn-ghost" onClick={onCancel}>
          Annuler
        </button>
      </div>
    </form>
  );
}

function ModuleLine({ module, onPay }: { module: ModuleBalance; onPay?: () => void }) {
  const { priceAr, billedAr, billedSeconds, finished } = module;
  // L'écart n'a de sens que dépassé, ou une fois le module terminé.
  const gap =
    priceAr !== null && billedAr !== null && (billedAr > priceAr || finished)
      ? billedAr - priceAr
      : 0;
  return (
    <li className="space-y-1 py-3">
      <div className="flex items-start justify-between gap-3">
        <span className="leading-snug font-semibold">{module.title}</span>
        <span className={`${chip} ${tones[module.status]}`}>
          {MODULE_PAYMENT_LABELS[module.status]}
        </span>
      </div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 text-sm">
        <dt className="text-muted">Prévu</dt>
        <dd>
          {formatDuration(module.estimatedMinutes)} · {money(priceAr)}
        </dd>
        <dt className="text-muted">Réalisé</dt>
        <dd className="flex flex-wrap items-center gap-x-2">
          <span>
            {formatSpent(billedSeconds)} · <strong>{money(billedAr)}</strong>
          </span>
          {gap !== 0 && <Gap amount={gap} />}
        </dd>
        <dt className="text-muted">Payé</dt>
        <dd className="flex flex-wrap items-center justify-between gap-2">
          <span>{formatAmount(module.paidAr)}</span>
          {onPay && module.payableAr !== 0 && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              aria-label={`Encaisser pour ${module.title}`}
              onClick={onPay}
            >
              Encaisser
            </button>
          )}
        </dd>
      </dl>
    </li>
  );
}

/** Le compte d'une inscription : situation, modules, historique. */
export function PaymentReport({
  account,
  onPay,
  onRevoke,
}: {
  account: PaymentAccount;
  /** Renseigné pour qui encaisse. */
  onPay?: (module: ModuleBalance | null) => void;
  onRevoke?: (record: PaymentRecord) => void;
}) {
  const { billing, modules, records, payableAr } = account;
  const { billedAr, paidAr, lateAr, completed } = billing;
  const beyond = billedAr === null ? 0 : Math.max(0, paidAr - billedAr);
  const totals = [
    ['Estimation', money(billing.totalAr), `pour ${formatDuration(billing.totalMinutes)} prévues`],
    [
      completed ? 'Montant final' : 'Facturé à ce jour',
      money(billedAr),
      `pour ${formatSpent(billing.billedSeconds)} passées`,
    ],
    ['Déjà payé', formatAmount(paidAr), null],
    ['À payer maintenant', money(lateAr), null],
  ] as const;

  return (
    <div className="space-y-5">
      <div className="space-y-3">
        <PaymentBadge billing={billing} />
        <dl className="grid grid-cols-2 gap-2">
          {totals.map(([label, value, detail]) => (
            <div key={label} className="rounded-2xl bg-brand-50 p-3">
              <dt className="text-sm text-muted">{label}</dt>
              <dd
                className={`text-lg font-extrabold ${label === 'À payer maintenant' && lateAr ? 'text-red-700' : ''}`}
              >
                {value}
              </dd>
              {detail && <dd className="text-xs text-muted">{detail}</dd>}
            </div>
          ))}
        </dl>
        <TimeMeter billing={billing} />
        <p className="font-semibold">{comparison(billing)}</p>
        {beyond > 0 && (
          <p className="text-sm">
            <strong>
              {completed ? 'Trop-perçu' : 'Payé d’avance'} : {formatAmount(beyond)}
            </strong>
            {completed && ' (à rembourser ou à reporter)'}
          </p>
        )}
      </div>

      <section>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-bold">Par module</h3>
          {onPay && payableAr !== 0 && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => onPay(null)}>
              <Banknote className="size-4" aria-hidden /> Encaisser pour la formation
            </button>
          )}
        </div>
        <ul aria-label="Paiement par module" className="mt-1 divide-y divide-line">
          {modules.map((module) => (
            <ModuleLine
              key={module.moduleId}
              module={module}
              onPay={onPay && (() => onPay(module))}
            />
          ))}
        </ul>
      </section>

      <section>
        <h3 className="font-bold">Historique des règlements</h3>
        {records.length ? (
          <ol aria-label="Historique des règlements" className="mt-1 divide-y divide-line">
            {records.map((record) => (
              <li key={record.id} className="flex items-start justify-between gap-3 py-2">
                <span className={record.cancelledAt ? 'text-muted line-through' : ''}>
                  <span className="block">
                    <strong>{formatAmount(record.amountAr)}</strong> ·{' '}
                    {record.moduleTitle ?? 'Toute la formation'}
                  </span>
                  <span className="text-sm text-muted">
                    {formatDate(record.paidOn)} · {PAYMENT_METHOD_LABELS[record.method]}
                    {record.reference && ` · ${record.reference}`} · saisi par {record.recordedBy}
                  </span>
                </span>
                {record.cancelledAt ? (
                  <span className={`${chip} ${tones.UNPRICED}`}>Annulé</span>
                ) : (
                  onRevoke && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm shrink-0 text-red-700"
                      onClick={() => onRevoke(record)}
                    >
                      <Undo2 className="size-4" aria-hidden /> Annuler
                    </button>
                  )
                )}
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-muted">Aucun règlement enregistré.</p>
        )}
      </section>

      {!onPay && (
        <p className="rounded-xl bg-surface p-3 text-sm text-muted">
          Le montant suit le temps chronométré. Mettez la formation en pause quand vous ne
          travaillez pas.
        </p>
      )}
    </div>
  );
}

/** Demande confirmation puis annule un règlement. */
export function useRevokePayment(onDone?: (account: PaymentAccount) => void) {
  const client = useQueryClient();
  const confirm = useConfirm();
  const notify = useToast();
  const revoke = useMutation({
    mutationFn: ({ enrollmentPath, id }: { enrollmentPath: string; id: number }) =>
      api<PaymentAccount>(`${enrollmentPath}/${id}`, { method: 'DELETE' }),
    onSuccess: async (account) => {
      notify('Règlement annulé.');
      onDone?.(account);
      await refreshPayments(client);
    },
    onError: (error) => notify(error.message, 'info'),
  });
  return async (enrollmentPath: string, payment: PaymentRecord) => {
    const sure = await confirm({
      title: 'Annuler ce règlement ?',
      message: `${formatAmount(payment.amountAr)} ne comptera plus. L’enregistrement reste dans l’historique.`,
      confirmLabel: 'Oui, l’annuler',
    });
    if (sure) revoke.mutate({ enrollmentPath, id: payment.id });
  };
}

export function PaymentsDialog({
  path,
  title,
  canRecord,
  startPaying = false,
  onClose,
}: {
  path: string;
  title: string;
  canRecord: boolean;
  /** Ouvre aussitôt le formulaire d'encaissement. */
  startPaying?: boolean;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useId();
  const client = useQueryClient();
  const notify = useToast();
  const [paying, setPaying] = useState<{ module: ModuleBalance | null } | null>(
    startPaying ? { module: null } : null,
  );
  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);
  const query = useQuery({
    queryKey: ['payments', path],
    queryFn: () => api<PaymentAccount>(path),
    staleTime: 0,
  });
  const keep = (account: PaymentAccount) => client.setQueryData(['payments', path], account);
  const record = useMutation({
    mutationFn: (body: object) => api<PaymentAccount>(path, { method: 'POST', body }),
    onSuccess: async (account) => {
      setPaying(null);
      notify('Règlement enregistré.');
      keep(account);
      await refreshPayments(client);
    },
  });
  const askRevoke = useRevokePayment(keep);

  return (
    <dialog
      ref={dialog}
      aria-labelledby={heading}
      onClose={onClose}
      className="m-auto max-h-[min(48rem,calc(100dvh-2rem))] w-[min(40rem,calc(100%-1rem))] rounded-3xl p-0 text-left text-base font-normal whitespace-normal text-ink shadow-lift backdrop:bg-brand-950/60 backdrop:backdrop-blur-sm open:animate-pop"
    >
      <div className="space-y-4 p-5 sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id={heading} className="text-xl font-bold">
              {canRecord ? 'Paiements' : 'Mes paiements'}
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
          <>
            {paying && query.data.payableAr !== 0 && (
              <PaymentForm
                key={paying.module?.moduleId ?? 'formation'}
                account={query.data}
                module={paying.module}
                pending={record.isPending}
                error={record.error}
                onSubmit={(body) => record.mutate(body)}
                onCancel={() => setPaying(null)}
              />
            )}
            <PaymentReport
              account={query.data}
              onPay={
                canRecord
                  ? (module) => {
                      record.reset();
                      setPaying({ module });
                    }
                  : undefined
              }
              onRevoke={canRecord ? (payment) => void askRevoke(path, payment) : undefined}
            />
          </>
        ) : query.isError ? (
          <ErrorState error={query.error} onRetry={() => void query.refetch()} />
        ) : (
          <Spinner />
        )}
      </div>
    </dialog>
  );
}

export function PaymentsButton({
  path,
  title,
  canRecord = false,
  className = 'btn btn-ghost btn-sm',
}: {
  /** Adresse du compte : celle de l'apprenant ou celle de son formateur. */
  path: string;
  title: string;
  canRecord?: boolean;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)}>
        <Banknote className="size-4" aria-hidden />
        {canRecord ? 'Paiements' : 'Mes paiements'}
      </button>
      {open && (
        <PaymentsDialog
          path={path}
          title={title}
          canRecord={canRecord}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

export const ownPaymentsPath = (slug: string) => `/learn/${encodeURIComponent(slug)}/payments`;
