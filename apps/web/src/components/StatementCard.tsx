import {
  ENTRY_SOURCE_LABELS,
  PAYMENT_METHOD_LABELS,
  STATEMENT_STATUS_LABELS,
  type Statement,
  type StatementStatus,
} from '@formeo/shared';
import { ChevronDown } from 'lucide-react';
import type { ReactNode } from 'react';
import { formatAr, formatDate, formatTime, formatWorked } from '../lib/format';
import { ScrollRow } from './ScrollRow';

const tones: Record<StatementStatus, string> = {
  SUBMITTED: '!bg-amber-100 !text-amber-900',
  PAID: '!bg-sky-100 !text-sky-900',
  RECEIVED: '!bg-emerald-100 !text-emerald-800',
  REJECTED: '!bg-red-100 !text-red-800',
};

/** Les saisies manuelles sont mises en évidence pour la vérification. */
export function SourceBadge({ source }: { source: keyof typeof ENTRY_SOURCE_LABELS }) {
  return (
    <span className={`chip ${source === 'MANUAL' ? '!bg-amber-100 !text-amber-900' : ''}`}>
      {ENTRY_SOURCE_LABELS[source]}
    </span>
  );
}

export function StatementCard({
  statement,
  showInstructor = false,
  children,
}: {
  statement: Statement;
  showInstructor?: boolean;
  children?: ReactNode;
}) {
  return (
    <article aria-label={`Relevé n° ${statement.id}`} className="card">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 p-5">
        <div className="min-w-48 flex-1">
          <h3 className="font-bold">
            Relevé n° {statement.id}
            {showInstructor && ` · ${statement.instructor.name}`}
          </h3>
          <p className="text-sm text-muted">
            {showInstructor && `${statement.instructor.email} · `}
            Envoyé le {formatDate(statement.submittedAt)}
          </p>
        </div>
        <span className={`chip ${tones[statement.status]}`}>
          {STATEMENT_STATUS_LABELS[statement.status]}
        </span>
        <p className="text-right">
          <span className="block text-xl font-bold">{formatAr(statement.totalAr)}</span>
          <span className="text-sm text-muted">{formatWorked(statement.totalSeconds)}</span>
        </p>
      </div>

      {statement.method && (
        <p className="border-t border-line px-5 py-3 text-sm">
          Payé le {formatDate(statement.decidedAt!)} · {PAYMENT_METHOD_LABELS[statement.method]}
          {statement.reference && ` · Référence : ${statement.reference}`}
          {statement.receivedAt && ` · Réception confirmée le ${formatDate(statement.receivedAt)}`}
        </p>
      )}
      {statement.status === 'REJECTED' && (
        <p className="border-t border-line bg-red-50 px-5 py-3 text-sm text-red-800">
          Motif du refus : {statement.rejectionReason}
        </p>
      )}

      <details className="accordion group border-t border-line">
        <summary className="flex list-none items-center gap-2 px-5 py-3 font-semibold text-brand-700 hover:bg-brand-50">
          <ChevronDown className="size-4 transition-transform group-open:rotate-180" aria-hidden />
          Détail des sessions ({statement.lines.length})
        </summary>
        <ScrollRow rowClassName="px-5 pb-4">
          <table className="w-full min-w-xl text-left text-sm">
            <thead className="text-muted">
              <tr>
                {['Date', 'Horaire', 'Formation et note', 'Durée', 'Taux', 'Montant'].map((h) => (
                  <th key={h} scope="col" className="py-2 pr-3 font-semibold">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {statement.lines.map((line, i) => (
                <tr key={i} className="align-top">
                  <td className="py-2 pr-3 whitespace-nowrap">{formatDate(line.startedAt)}</td>
                  <td className="py-2 pr-3 whitespace-nowrap">
                    {formatTime(line.startedAt)} – {formatTime(line.endedAt)}
                    <span className="mt-1 block">
                      <SourceBadge source={line.source} />
                    </span>
                  </td>
                  <td className="py-2 pr-3">
                    {line.courseTitle ?? 'Sans formation précise'}
                    {line.note && <span className="block text-muted">{line.note}</span>}
                  </td>
                  <td className="py-2 pr-3 whitespace-nowrap">{formatWorked(line.seconds)}</td>
                  <td className="py-2 pr-3 whitespace-nowrap">{formatAr(line.rateAr)}/h</td>
                  <td className="py-2 font-semibold whitespace-nowrap">
                    {formatAr(line.amountAr)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </ScrollRow>
      </details>
      {children && <div className="border-t border-line p-5">{children}</div>}
    </article>
  );
}
