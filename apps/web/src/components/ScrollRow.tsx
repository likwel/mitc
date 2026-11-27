import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { prefersReducedMotion } from './motion';

function Arrow({ side, onClick }: { side: 'left' | 'right'; onClick: () => void }) {
  const left = side === 'left';
  const Icon = left ? ChevronLeft : ChevronRight;
  return (
    <div
      className={`pointer-events-none absolute inset-y-0 z-10 flex w-16 animate-fade-in items-center ${left ? 'left-0 justify-start bg-linear-to-r' : 'right-0 justify-end bg-linear-to-l'} from-(--fade) from-40% to-transparent`}
    >
      <button
        type="button"
        className="pointer-events-auto flex size-9 items-center justify-center rounded-full border border-brand-200 bg-white text-brand-700 shadow-card transition-colors hover:border-brand-500 hover:bg-brand-50"
        aria-label={left ? 'Défiler vers la gauche' : 'Défiler vers la droite'}
        onClick={onClick}
      >
        <Icon className="size-5" aria-hidden />
      </button>
    </div>
  );
}

/**
 * Rangée qui défile horizontalement. Des flèches apparaissent seulement quand tout ne
 * tient pas à l'écran ; l'élément choisi est ramené dans la zone visible.
 */
export function ScrollRow({
  children,
  className = '',
  rowClassName = '',
  fade = 'white',
}: {
  children: ReactNode;
  className?: string;
  rowClassName?: string;
  /** Couleur du fond, pour le fondu sous les flèches. */
  fade?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ start: false, end: false });

  const measure = useCallback(() => {
    const row = ref.current;
    if (!row) return;
    const start = row.scrollLeft > 2;
    const end = row.scrollLeft < row.scrollWidth - row.clientWidth - 2;
    setEdges((now) => (now.start === start && now.end === end ? now : { start, end }));
  }, []);

  // Le contenu ou la fenêtre peuvent changer à tout moment.
  useEffect(() => {
    measure();
    if (typeof ResizeObserver === 'undefined' || !ref.current) return;
    const observer = new ResizeObserver(measure);
    observer.observe(ref.current);
    for (const child of ref.current.children) observer.observe(child);
    return () => observer.disconnect();
  });

  const selected = useRef<Element | null>(null);
  useEffect(() => {
    const row = ref.current;
    const item = row?.querySelector('[aria-pressed="true"], [aria-selected="true"]') ?? null;
    if (!row || !item || item === selected.current) return;
    selected.current = item;
    const box = row.getBoundingClientRect();
    const target = item.getBoundingClientRect();
    if (target.left < box.left) row.scrollLeft -= box.left - target.left + 48;
    else if (target.right > box.right) row.scrollLeft += target.right - box.right + 48;
  });

  const move = (direction: number) =>
    ref.current?.scrollBy({
      left: direction * Math.max(160, ref.current.clientWidth * 0.75),
      behavior: prefersReducedMotion() ? 'auto' : 'smooth',
    });

  return (
    <div
      className={`relative max-w-full min-w-0 ${className}`}
      style={{ '--fade': fade } as React.CSSProperties}
    >
      <div ref={ref} onScroll={measure} className={`no-scrollbar overflow-x-auto ${rowClassName}`}>
        {children}
      </div>
      {edges.start && <Arrow side="left" onClick={() => move(-1)} />}
      {edges.end && <Arrow side="right" onClick={() => move(1)} />}
    </div>
  );
}
