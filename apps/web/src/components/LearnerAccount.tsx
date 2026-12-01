import type { Billing } from '@formeo/shared';
import { formatAr, formatDuration, formatSpent } from '../lib/format';

/**
 * Ce que l'apprenant doit savoir de sa formation : le temps écoulé, le montant facturé pour ce
 * temps et ce qu'il reste à payer au formateur. Le formateur voit les mêmes chiffres.
 */
export function LearnerAccount({
  billing,
  seconds,
  finalSeconds = null,
  layout = 'list',
  className = '',
}: {
  billing: Billing;
  /** Temps écoulé sur la formation ; omis quand il est déjà écrit à côté. */
  seconds?: number;
  finalSeconds?: number | null;
  /** « bar » : sur une ligne, réduite à l'essentiel sur téléphone. */
  layout?: 'list' | 'bar';
  className?: string;
}) {
  const { doneMinutes, totalMinutes, totalAr, billedSeconds, billedAr, paidAr, lateAr } = billing;
  const bar = layout === 'bar';
  const extra = bar ? 'max-sm:hidden' : '';
  const wording = bar ? 'max-sm:sr-only' : '';
  const money = (amount: number | null) => (amount === null ? 'Non défini' : formatAr(amount));
  return (
    <dl
      aria-label="Temps et montant"
      className={`text-sm ${bar ? 'flex flex-wrap items-center gap-x-3 gap-y-0.5 sm:gap-x-5' : ''} ${className}`}
    >
      {seconds !== undefined && (
        <div>
          <dt className="inline text-muted">Temps écoulé : </dt>
          <dd className="inline font-bold tabular-nums">{formatSpent(seconds)}</dd>
        </div>
      )}
      {finalSeconds !== null && (
        <div className={extra}>
          <dt className="inline text-muted">Temps total final : </dt>
          <dd className="inline font-bold">{formatSpent(finalSeconds)}</dd>
        </div>
      )}
      {!bar && (
        <>
          <div>
            <dt className="inline text-muted">Heures terminées : </dt>
            <dd className="inline">
              <strong>{formatDuration(doneMinutes)}</strong> sur {formatDuration(totalMinutes)}{' '}
              prévues
            </dd>
          </div>
          <div>
            <dt className="inline text-muted">Estimation : </dt>
            <dd className="inline">{money(totalAr)}</dd>
          </div>
        </>
      )}
      <div className={extra}>
        <dt className="inline text-muted">Facturé : </dt>
        <dd className="inline">
          <strong>{money(billedAr)}</strong> pour {formatSpent(billedSeconds)}
        </dd>
      </div>
      {paidAr > 0 && (
        <div className={extra}>
          <dt className="inline text-muted">Déjà payé : </dt>
          <dd className="inline font-bold">{formatAr(paidAr)}</dd>
        </div>
      )}
      <div>
        <dt className="inline text-muted">
          À payer <span className={wording}>au formateur </span>:{' '}
        </dt>
        <dd className="inline">
          <strong>{money(lateAr)}</strong>
        </dd>
      </div>
    </dl>
  );
}
