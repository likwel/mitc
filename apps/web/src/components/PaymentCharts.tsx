import { formatAmount, PAYMENT_METHOD_LABELS, type PaymentDashboard } from '@formeo/shared';
import { Table2 } from 'lucide-react';
import { useState } from 'react';
import { plural } from '../lib/format';
import { axisLabel, monthName, niceMax } from '../lib/payments';

/**
 * Encaissements des six derniers mois. Une seule série : le titre la nomme, sans légende.
 * Chaque colonne se survole ou se parcourt au clavier ; un tableau donne les mêmes chiffres.
 */
export function MonthlyColumns({ months }: { months: PaymentDashboard['months'] }) {
  const [table, setTable] = useState(false);
  const [active, setActive] = useState<number | null>(null);
  const top = niceMax(Math.max(...months.map((m) => m.amountAr)));
  const ticks = [top, top / 2, 0];
  const empty = months.every((m) => !m.amountAr);
  const last = months.length - 1;

  return (
    <section aria-labelledby="chart-months" className="card p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="chart-months" className="font-bold">
          Encaissements par mois (Ar)
        </h2>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          aria-pressed={table}
          onClick={() => setTable(!table)}
        >
          <Table2 className="size-4" aria-hidden />{' '}
          {table ? 'Voir le graphique' : 'Voir le tableau'}
        </button>
      </div>
      {table ? (
        <table className="mt-3 w-full text-left">
          <thead>
            <tr className="text-sm text-muted">
              <th scope="col" className="py-1 font-semibold">
                Mois
              </th>
              <th scope="col" className="py-1 text-right font-semibold">
                Règlements
              </th>
              <th scope="col" className="py-1 text-right font-semibold">
                Montant
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line tabular-nums">
            {months.map((m) => (
              <tr key={m.month}>
                <th scope="row" className="py-1.5 font-normal capitalize">
                  {monthName(m.month, true)}
                </th>
                <td className="py-1.5 text-right">{m.count}</td>
                <td className="py-1.5 text-right font-bold">{formatAmount(m.amountAr)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : empty ? (
        <p className="py-16 text-center text-muted">Aucun encaissement sur ces six mois.</p>
      ) : (
        <div className="mt-6 grid grid-cols-[auto_1fr] gap-x-2">
          <div aria-hidden className="flex h-44 flex-col justify-between text-right">
            {ticks.map((tick) => (
              <span key={tick} className="h-0 -translate-y-2 text-xs text-muted tabular-nums">
                {axisLabel(tick)}
              </span>
            ))}
          </div>
          <div className="relative h-44">
            {ticks.map((tick) => (
              <span
                key={tick}
                aria-hidden
                className="absolute inset-x-0 border-t border-line"
                style={{ bottom: `${(tick / top) * 100}%` }}
              />
            ))}
            <ol aria-label="Montant encaissé chaque mois" className="absolute inset-0 flex">
              {months.map((m, i) => {
                const height = (m.amountAr / top) * 100;
                return (
                  <li key={m.month} className="relative flex-1">
                    {/* Toute la bande répond au pointeur, pas seulement la colonne. */}
                    <button
                      type="button"
                      className="group flex size-full items-end justify-center"
                      aria-label={`${monthName(m.month, true)} : ${formatAmount(m.amountAr)}, ${plural(m.count, 'règlement')}`}
                      onPointerEnter={() => setActive(i)}
                      onPointerLeave={() => setActive(null)}
                      onFocus={() => setActive(i)}
                      onBlur={() => setActive(null)}
                    >
                      <span
                        className="w-full max-w-6 rounded-t bg-brand-600 transition-[height,filter] duration-300 group-hover:brightness-125"
                        style={{ height: `${height}%`, minHeight: m.amountAr ? 2 : 0 }}
                      />
                    </button>
                    {/* Étiquette directe sur le mois en cours seulement. */}
                    {i === last && active === null && m.amountAr > 0 && (
                      <span
                        aria-hidden
                        className="pointer-events-none absolute left-1/2 -translate-x-1/2 text-xs font-bold whitespace-nowrap"
                        style={{ bottom: `calc(${height}% + 4px)` }}
                      >
                        {formatAmount(m.amountAr)}
                      </span>
                    )}
                    {active === i && (
                      <span
                        role="tooltip"
                        className={`pointer-events-none absolute z-10 rounded-lg bg-brand-950 px-3 py-2 text-xs whitespace-nowrap text-white shadow-lift ${i === 0 ? 'left-0' : i === last ? 'right-0' : 'left-1/2 -translate-x-1/2'}`}
                        style={{ bottom: `calc(${Math.min(height, 70)}% + 8px)` }}
                      >
                        <strong className="block text-sm">{formatAmount(m.amountAr)}</strong>
                        <span className="capitalize">{monthName(m.month, true)}</span> ·{' '}
                        {plural(m.count, 'règlement')}
                      </span>
                    )}
                  </li>
                );
              })}
            </ol>
          </div>
          <span />
          <div aria-hidden className="flex">
            {months.map((m) => (
              <span key={m.month} className="flex-1 pt-1.5 text-center text-xs text-muted">
                {monthName(m.month)}
              </span>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

/** Encaissé par moyen de paiement : une barre par moyen, sa valeur au bout. */
export function MethodBars({ methods }: { methods: PaymentDashboard['methods'] }) {
  const top = Math.max(1, ...methods.map((m) => m.amountAr));
  return (
    <section aria-labelledby="chart-methods" className="card p-5">
      <h2 id="chart-methods" className="font-bold">
        Par moyen de paiement (depuis le début)
      </h2>
      <ul className="mt-4 space-y-4">
        {methods.map((m) => (
          <li key={m.method}>
            <p className="flex justify-between gap-3 text-sm">
              <span>
                {PAYMENT_METHOD_LABELS[m.method]}
                <span className="text-muted"> · {plural(m.count, 'règlement')}</span>
              </span>
              <strong className="tabular-nums">{formatAmount(m.amountAr)}</strong>
            </p>
            <div aria-hidden className="mt-1 h-3 border-l border-line">
              <div
                className="h-full rounded-r bg-brand-600 transition-[width] duration-500"
                style={{
                  width: `${(m.amountAr / top) * 100}%`,
                  minWidth: m.amountAr ? 2 : 0,
                }}
              />
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
