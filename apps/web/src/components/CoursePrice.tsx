import type { ModuleOutline, PriceSummary } from '@formeo/shared';
import { Calculator } from 'lucide-react';
import { useId, useState } from 'react';
import { formatAr, formatDuration, formatHourlyPrice } from '../lib/format';

const minutesOf = (module: ModuleOutline) =>
  module.lessons.reduce((total, lesson) => total + lesson.durationMinutes, 0);

/**
 * Fiche d'une formation : le prix d'une heure est affiché ; le total estimatif, module par
 * module, apparaît à la demande.
 */
export function CoursePrice({ price, modules }: { price: PriceSummary; modules: ModuleOutline[] }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const defined = price.totalAr !== null;
  const priced = modules.some((module) => module.priceAr !== null);
  const minutes = modules.reduce((total, module) => total + minutesOf(module), 0);
  return (
    <div>
      <p>
        <span className="text-sm font-bold text-muted">Prix par heure</span>
        <span className="block text-3xl font-extrabold">{formatHourlyPrice(price)}</span>
        {defined && <span className="text-sm text-muted">par participant</span>}
      </p>
      {priced && (
        <>
          <button
            type="button"
            className="btn btn-ghost btn-sm mt-1 -ml-3"
            aria-expanded={open}
            aria-controls={id}
            onClick={() => setOpen(!open)}
          >
            <Calculator className="size-4" aria-hidden />
            {open ? 'Masquer le prix total estimatif' : 'Voir le prix total estimatif'}
          </button>
          <div id={id} aria-live="polite">
            {open && (
              <div className="mt-1 animate-slide-down space-y-2 rounded-xl bg-brand-50 px-4 py-3">
                <p>
                  <strong className="block text-xl">
                    {defined ? `${formatAr(price.totalAr!)} au total (estimation)` : 'Non défini'}
                  </strong>
                  <span className="text-sm text-muted">
                    pour {formatDuration(minutes)}, par participant
                  </span>
                </p>
                <ol
                  aria-label="Prix par module"
                  className="divide-y divide-brand-200 border-t border-brand-200 text-sm"
                >
                  {modules.map((module, i) => (
                    <li key={module.id} className="flex justify-between gap-3 py-1.5">
                      <span className="min-w-0">
                        {i + 1}. {module.title}
                      </span>
                      <strong className="shrink-0">
                        {module.priceAr === null ? 'Non défini' : formatAr(module.priceAr)}
                      </strong>
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
