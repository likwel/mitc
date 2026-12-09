import { AppWindow, Maximize2, Minimize2, MoveDiagonal2 } from 'lucide-react';
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

/** Place de la vidéo flottante dans la page, en pixels. */
export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

const MIN = { width: 260, height: 200 };
const MARGIN = 16;
const STEP = 24;
/** Le bouton de la messagerie occupe le bas à droite : il ne doit pas cacher le coin à étirer. */
const CHAT = 80;
const SIZE = { width: 480, height: 360 };

const between = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

/** La vidéo reste entière à l'écran, quelle que soit la taille de celui-ci. */
export function fit({ x, y, width, height }: Rect): Rect {
  const w = between(width, MIN.width, Math.max(MIN.width, window.innerWidth));
  const h = between(height, MIN.height, Math.max(MIN.height, window.innerHeight));
  return {
    width: w,
    height: h,
    x: between(x, 0, Math.max(0, window.innerWidth - w)),
    y: between(y, 0, Math.max(0, window.innerHeight - h)),
  };
}

/** Au premier détachement : en bas à gauche, la visio d'origine reste lisible à droite. */
export function firstPlace(): Rect {
  const width = Math.min(400, window.innerWidth - 2 * MARGIN);
  const height = 300;
  return fit({ x: MARGIN, y: window.innerHeight - height - CHAT, width, height });
}

const arrows: Record<string, [number, number]> = {
  ArrowLeft: [-STEP, 0],
  ArrowRight: [STEP, 0],
  ArrowUp: [0, -STEP],
  ArrowDown: [0, STEP],
};

/** Suit un glissement à la souris ou au doigt, et les flèches du clavier. */
function useDrag(rect: Rect, apply: (from: Rect, dx: number, dy: number) => void) {
  const start = useRef<{ x: number; y: number; rect: Rect } | null>(null);
  const stop = () => (start.current = null);
  return {
    onPointerDown: (event: React.PointerEvent<HTMLElement>) => {
      if (event.button !== 0) return;
      event.preventDefault();
      // Le pointeur reste suivi même s'il quitte la poignée.
      event.currentTarget.setPointerCapture?.(event.pointerId);
      start.current = { x: event.clientX, y: event.clientY, rect };
    },
    onPointerMove: (event: React.PointerEvent) => {
      const from = start.current;
      if (from) apply(from.rect, event.clientX - from.x, event.clientY - from.y);
    },
    onPointerUp: stop,
    onPointerCancel: stop,
    onKeyDown: (event: KeyboardEvent) => {
      const move = arrows[event.key];
      if (!move) return;
      event.preventDefault();
      apply(rect, ...move);
    },
  };
}

/** Vidéo détachée dans la page : on la glisse par sa barre, on l'étire par son coin. */
export function FloatingVideo({
  rect,
  onRect,
  onWindow,
  onDock,
  returns,
  title = 'Visio',
  children,
}: {
  rect: Rect;
  onRect: (rect: Rect) => void;
  /** Absent si ce navigateur ne sait pas ouvrir une autre fenêtre. */
  onWindow?: () => void;
  onDock: () => void;
  /** Hors de la salle : le bouton y ramène au lieu de rattacher la vidéo à sa colonne. */
  returns?: boolean;
  title?: string;
  children: ReactNode;
}) {
  // L'écran tourne ou la fenêtre rétrécit : la vidéo revient à portée.
  const current = useRef(rect);
  current.current = rect;
  useEffect(() => {
    const resize = () => onRect(fit(current.current));
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, [onRect]);

  const move = useDrag(rect, (from, dx, dy) =>
    onRect(fit({ ...from, x: from.x + dx, y: from.y + dy })),
  );
  const resize = useDrag(rect, (from, dx, dy) =>
    onRect(
      fit({
        ...from,
        // Le coin haut gauche reste en place : l'agrandissement s'arrête au bord.
        width: Math.min(from.width + dx, window.innerWidth - from.x),
        height: Math.min(from.height + dy, window.innerHeight - from.y),
      }),
    ),
  );

  return createPortal(
    <section
      aria-label="Vidéo détachée"
      style={{ left: rect.x, top: rect.y, width: rect.width, height: rect.height }}
      className="no-print fixed z-45 flex flex-col overflow-hidden rounded-xl border border-white/20 bg-brand-950 shadow-lift"
    >
      <div className="flex shrink-0 items-center gap-1 bg-brand-900 pr-1 text-white">
        <button
          type="button"
          aria-label="Déplacer la vidéo"
          title="Glisser pour déplacer (ou les flèches du clavier)"
          className="min-w-0 flex-1 cursor-move touch-none truncate px-3 py-1.5 text-left text-sm font-bold"
          {...move}
        >
          {title}
        </button>
        {onWindow && (
          <button
            type="button"
            aria-label="Ouvrir dans une autre fenêtre"
            title="Ouvrir dans une autre fenêtre"
            className="flex size-8 shrink-0 items-center justify-center rounded-lg hover:bg-white/15"
            onClick={onWindow}
          >
            <AppWindow className="size-4" aria-hidden />
          </button>
        )}
        <button
          type="button"
          aria-label={returns ? 'Retourner à la salle de cours' : 'Rattacher la vidéo'}
          title={returns ? 'Retourner à la salle de cours' : 'Rattacher la vidéo'}
          className="flex size-8 shrink-0 items-center justify-center rounded-lg hover:bg-white/15"
          onClick={onDock}
        >
          {returns ? (
            <Maximize2 className="size-4" aria-hidden />
          ) : (
            <Minimize2 className="size-4" aria-hidden />
          )}
        </button>
      </div>
      <div className="min-h-0 flex-1">{children}</div>
      <button
        type="button"
        aria-label="Redimensionner la vidéo"
        title="Glisser pour redimensionner (ou les flèches du clavier)"
        className="absolute right-0 bottom-0 flex size-6 cursor-nwse-resize touch-none items-center justify-center rounded-tl-lg bg-black/60 text-white"
        {...resize}
      >
        <MoveDiagonal2 className="size-3.5 -scale-x-100" aria-hidden />
      </button>
    </section>,
    document.body,
  );
}

/** Fenêtre « incrustation » de Chrome et Edge : elle reste au-dessus des autres. */
interface PictureInPicture {
  requestWindow: (size: { width: number; height: number }) => Promise<Window>;
}
const pictureInPicture = () =>
  (window as Window & { documentPictureInPicture?: PictureInPicture }).documentPictureInPicture;

/** Sur téléphone, « une autre fenêtre » serait un onglet qui cache le cours. */
const canOpenWindow = () =>
  !!pictureInPicture() || !!window.matchMedia?.('(pointer: fine)').matches;

/** La nouvelle fenêtre reçoit l'apparence de Formeo : elle naît vide. */
function dress(target: Window) {
  const page = target.document;
  page.head.replaceChildren(
    ...[...document.querySelectorAll('style, link[rel="stylesheet"]')].map((node) => {
      const copy = node.cloneNode(true) as HTMLElement;
      // La fenêtre vide n'a pas d'adresse : les chemins doivent être complets.
      if (node instanceof HTMLLinkElement) copy.setAttribute('href', node.href);
      return copy;
    }),
  );
  page.title = 'Formeo · Visio';
  page.documentElement.lang = 'fr';
  page.body.replaceChildren();
  page.body.className = 'h-dvh overflow-hidden bg-brand-950';
  return target;
}

/**
 * Autre fenêtre pour la vidéo. À ouvrir depuis un clic ; elle se ferme avec la salle,
 * et la vidéo revient dans la page quand on la ferme.
 */
export function useVideoWindow() {
  const [target, setTarget] = useState<Window | null>(null);
  useEffect(() => {
    if (!target) return;
    const closed = () => setTarget(null);
    const close = () => target.close();
    target.addEventListener('pagehide', closed);
    window.addEventListener('pagehide', close);
    return () => {
      target.removeEventListener('pagehide', closed);
      window.removeEventListener('pagehide', close);
      target.close();
    };
  }, [target]);

  /** Faux si le navigateur a refusé. */
  const open = async () => {
    const pip = pictureInPicture();
    const next = await (
      pip
        ? pip.requestWindow(SIZE)
        : Promise.resolve(
            window.open('', 'formeo-visio', `popup,width=${SIZE.width},height=${SIZE.height}`),
          )
    ).catch(() => null);
    if (next) setTarget(dress(next));
    return !!next;
  };
  const close = () => setTarget(null);
  return { target, open: canOpenWindow() ? open : undefined, close };
}

/** Affiche son contenu dans l'autre fenêtre ; les boutons y agissent sur cette page. */
export function InWindow({ target, children }: { target: Window; children: ReactNode }) {
  return createPortal(<div className="h-full">{children}</div>, target.document.body);
}
