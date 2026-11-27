import { ChevronLeft, ChevronRight } from 'lucide-react';

/** Première, dernière et voisines de la page courante ; 0 marque un saut. */
export function pageNumbers(page: number, pages: number): number[] {
  const shown = [...new Set([1, page - 1, page, page + 1, pages])]
    .filter((n) => n >= 1 && n <= pages)
    .sort((a, b) => a - b);
  return shown.flatMap((n, i) => {
    const gap = n - (shown[i - 1] ?? 0);
    // Un seul numéro manquant s'affiche tel quel.
    return gap === 2 ? [n - 1, n] : gap > 2 ? [0, n] : [n];
  });
}

export function Pagination({
  page,
  pages,
  onChange,
}: {
  page: number;
  pages: number;
  onChange: (page: number) => void;
}) {
  if (pages <= 1) return null;
  return (
    <nav
      aria-label="Pagination"
      className="mt-10 flex items-center justify-center gap-2 sm:gap-3 print:hidden"
    >
      <button
        type="button"
        className="btn btn-secondary btn-sm"
        aria-label="Page précédente"
        disabled={page <= 1}
        onClick={() => onChange(page - 1)}
      >
        <ChevronLeft className="size-4" aria-hidden />
        <span className="max-sm:hidden">Précédent</span>
      </button>
      <ol className="flex items-center gap-1 max-sm:hidden">
        {pageNumbers(page, pages).map((n, i) =>
          n ? (
            <li key={n}>
              <button
                type="button"
                aria-label={`Page ${n}`}
                aria-current={n === page ? 'page' : undefined}
                className={`size-9 rounded-lg font-bold transition-colors ${n === page ? 'bg-brand-600 text-white' : 'text-brand-700 hover:bg-brand-100'}`}
                onClick={() => onChange(n)}
              >
                {n}
              </button>
            </li>
          ) : (
            <li key={`saut${i}`} aria-hidden className="px-1 text-muted">
              …
            </li>
          ),
        )}
      </ol>
      <span className="px-2 font-semibold whitespace-nowrap sm:hidden">
        Page {page} sur {pages}
      </span>
      <button
        type="button"
        className="btn btn-secondary btn-sm"
        aria-label="Page suivante"
        disabled={page >= pages}
        onClick={() => onChange(page + 1)}
      >
        <span className="max-sm:hidden">Suivant</span>
        <ChevronRight className="size-4" aria-hidden />
      </button>
    </nav>
  );
}
