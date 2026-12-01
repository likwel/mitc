import { ChevronDown, X } from 'lucide-react';
import type { CourseInfo } from '../lib/course-info';

export function CloseInfoButton({ info }: { info: CourseInfo }) {
  return (
    <button
      type="button"
      className="icon-btn !size-8"
      aria-label="Masquer les informations"
      title="Masquer les informations"
      autoFocus={info.toggled}
      onClick={() => info.show(false)}
    >
      <X className="size-4" aria-hidden />
    </button>
  );
}

/**
 * Languette posée sur le haut de la leçon quand les informations sont fermées : elle ne prend
 * aucune hauteur au cours. Son parent doit être positionné.
 */
export function OpenInfoTab({ info, alert = false }: { info: CourseInfo; alert?: boolean }) {
  return (
    <button
      type="button"
      className={`absolute top-0 right-4 z-10 flex animate-slide-down items-center gap-1 rounded-b-xl border border-t-0 px-3 py-1 text-xs font-bold shadow-card transition-colors ${
        alert
          ? 'border-amber-300 bg-amber-100 text-amber-900 hover:bg-amber-200'
          : 'border-brand-200 bg-brand-50 text-brand-700 hover:bg-brand-100'
      }`}
      aria-label="Afficher les informations"
      title="Afficher les informations"
      autoFocus={info.toggled}
      onClick={() => info.show(true)}
    >
      Infos
      <ChevronDown className="size-3.5" aria-hidden />
    </button>
  );
}
