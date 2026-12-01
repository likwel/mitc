import type { Billing } from '@formeo/shared';
import { ChevronDown, Wallet } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { LearnerAccount } from './LearnerAccount';

/** Les heures et le prix d'une formation, repliés derrière un badge pour alléger la liste. */
export function HoursAndPrice({
  title,
  billing,
  seconds,
  finalSeconds,
  children,
}: {
  /** Distingue les badges entre eux pour les lecteurs d'écran. */
  title: string;
  billing: Billing;
  seconds: number;
  finalSeconds: number | null;
  /** Actions montrées avec le détail. */
  children?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div className="py-1">
      <button
        type="button"
        className="chip cursor-pointer transition-colors hover:bg-brand-200 aria-expanded:bg-brand-600 aria-expanded:text-white"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
      >
        <Wallet className="size-4" aria-hidden />
        Heures et prix
        <span className="sr-only"> : {title}</span>
        <ChevronDown
          className={`size-4 transition-transform duration-300 ${open ? 'rotate-180' : ''}`}
          aria-hidden
        />
      </button>
      <div id={id}>
        {open && (
          <div className="mt-2 animate-slide-down rounded-xl border border-brand-200 p-3">
            <LearnerAccount billing={billing} seconds={seconds} finalSeconds={finalSeconds} />
            {children}
          </div>
        )}
      </div>
    </div>
  );
}
