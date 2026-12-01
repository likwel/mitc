import {
  LESSON_TYPE_LABELS,
  type ClassroomLesson,
  type CursorState,
  type SharedView,
  type ViewState,
} from '@formeo/shared';
import { MousePointer2 } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { formatDuration } from '../lib/format';
import { rangeFor, selectionIn } from '../lib/text-range';
import { ExampleTabsContext } from './ExampleBlock';
import { Markdown } from './Markdown';
import { prefersReducedMotion } from './motion';

/**
 * Largeur fixe de la page : tous les participants ont exactement la même mise en page,
 * seule l'échelle change selon l'écran. Les positions sont exprimées dans ces unités.
 */
export const SHEET_WIDTH = 720;
const SEND_EVERY_MS = 100;
/** Bandeau « Fin de la zone partagée », toujours présent en salle. */
export const END_HEIGHT = 28;
/** Après son arrivée, le formateur montre sa page à une salle qui n'en a pas. */
const LEAD_MS = 400;
/** Le temps que la page prenne sa taille (images, exemples) avant de retenir sa hauteur. */
const SETTLE_MS = 1500;
/** Après un geste, le défilement qui suit vient encore de la personne. */
const GESTURE_MS = 600;
const SCROLL_KEYS = new Set(['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' ']);
const COLORS = ['#dc2626', '#0f766e', '#b45309', '#7e22ce', '#1d4ed8'];

export type SharedPosition = Omit<ViewState, 'lessonId'>;

/** La salle, quand la page est partagée. */
export interface Sharing {
  view: SharedView | null;
  self: number;
  /** Faux : on regarde sans pouvoir agir. */
  control: boolean;
  /** La salle n'a pas encore de page partagée : montrer la mienne. */
  lead?: boolean;
  /** Hauteur de page commune à tous les écrans. */
  frame: number | null;
  cursors: (CursorState & { userId: number; name: string })[];
  onView: (position: SharedPosition) => void;
  onCursor: (cursor: CursorState) => void;
  onFrame: (height: number) => void;
}

export function SharedReader({
  lesson,
  sharing,
  quiz,
  footer,
  jump,
  onSections,
  resume,
  onPosition,
}: {
  lesson: ClassroomLesson;
  /** Null hors de la salle : lecture personnelle. */
  sharing: Sharing | null;
  /** Le test de la leçon, rendu à l'identique chez tout le monde. */
  quiz?: ReactNode;
  /** Bouton de fin de leçon, à la même place chez tout le monde. */
  footer?: ReactNode;
  /** Demande d'aller à une section ; « nonce » permet de la redemander. */
  jump?: { index: number; nonce: number } | null;
  /** Titres des sections de la leçon affichée. */
  onSections?: (titles: string[]) => void;
  /** Hauteur à retrouver à l'ouverture (0 en haut, 1 en bas). */
  resume?: { lessonId: number; ratio: number };
  /** La leçon affichée et la hauteur atteinte, à retenir pour la prochaine fois. */
  onPosition?: (lessonId: number, ratio: number) => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ width: SHEET_WIDTH, height: 0 });
  const [height, setHeight] = useState(0);
  // Hors de la salle, la page s'ajuste à un petit écran pour rester lisible.
  const sheetWidth = !sharing && box.width < SHEET_WIDTH ? box.width : SHEET_WIDTH;
  const scale = Math.min(1.3, box.width / sheetWidth);
  // En salle, le bas est réservé au bandeau de fin : il se voit sur tous les écrans.
  const ownFrame = Math.max(0, box.height - (sharing ? END_HEIGHT : 0)) / scale;
  const frame = sharing?.frame ? Math.min(sharing.frame, ownFrame) : ownFrame;
  // Dans la salle, chacun montre exactement le même passage.
  const visible = sharing && box.height ? Math.floor(frame * scale) : null;

  useLayoutEffect(() => {
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      const area = container.current;
      if (area) setBox({ width: area.clientWidth, height: area.clientHeight });
      if (sheet.current) setHeight(sheet.current.offsetHeight);
    });
    observer.observe(container.current!);
    observer.observe(sheet.current!);
    return () => observer.disconnect();
  }, []);

  // Les fonctions appelées plus tard lisent toujours les dernières valeurs.
  const latest = useRef({ sharing, scale, lessonId: lesson.id });
  latest.current = { sharing, scale, lessonId: lesson.id };

  // ---------- reprise là où l'on en était ----------
  /** Hauteur à retrouver une fois la page mise en forme. */
  const restoring = useRef<{ lessonId: number; ratio: number; until?: number } | null>(
    resume?.ratio ? { ...resume } : null,
  );
  const ratio = useRef(resume?.lessonId === lesson.id ? resume.ratio : 0);
  const shownLesson = useRef(lesson.id);
  const remember = useRef(onPosition);
  remember.current = onPosition;
  const settled = useRef<number>(undefined);
  useEffect(() => () => window.clearTimeout(settled.current), []);

  const inRoom = !!sharing;
  useEffect(() => {
    if (!inRoom || !box.height) return;
    const timer = window.setTimeout(
      () => latest.current.sharing?.onFrame(Math.max(100, Math.floor(ownFrame))),
      150,
    );
    return () => window.clearTimeout(timer);
  }, [inRoom, ownFrame, box.height]);

  // ---------- mes gestes ----------
  const gestureUntil = useRef(0);
  const dragging = useRef(false);
  const acting = () => dragging.current || Date.now() < gestureUntil.current;
  const gesture = (duration = GESTURE_MS) => {
    // La personne prend la page en main : rien ne la déplace plus.
    restoring.current = null;
    if (latest.current.sharing?.control) gestureUntil.current = Date.now() + duration;
  };
  useEffect(() => {
    const release = () => {
      if (!dragging.current) return;
      dragging.current = false;
      gestureUntil.current = Date.now() + GESTURE_MS;
    };
    window.addEventListener('pointerup', release);
    return () => window.removeEventListener('pointerup', release);
  }, []);

  const [ownTabs, setOwnTabs] = useState<number[]>([]);
  const tabsRef = useRef(ownTabs);
  tabsRef.current = ownTabs;
  const timer = useRef<number>(undefined);
  const publish = useCallback(() => {
    if (timer.current !== undefined) return;
    timer.current = window.setTimeout(() => {
      timer.current = undefined;
      const { sharing, scale } = latest.current;
      if (!sharing?.control || !scroller.current) return;
      sharing.onView({
        top: Math.max(0, scroller.current.scrollTop / scale),
        codeTabs: tabsRef.current,
      });
    }, SEND_EVERY_MS);
  }, []);
  useEffect(
    () => () => {
      window.clearTimeout(timer.current);
      timer.current = undefined;
    },
    [lesson.id],
  );

  /** Molette ou doigt : le geste est noté, et la position atteinte transmise. */
  const moving = () => {
    gesture();
    publish();
  };

  // ---------- la page partagée ----------
  const pending = useRef<number>(undefined);
  /** Place ma page comme la page partagée, une fois mes gestes terminés. */
  const follow = useCallback((evenMine: boolean) => {
    window.clearTimeout(pending.current);
    const { sharing, scale, lessonId } = latest.current;
    const view = sharing?.view;
    if (!sharing || !view || view.lessonId !== lessonId) return;
    if (sharing.control && (dragging.current || Date.now() < gestureUntil.current)) {
      pending.current = window.setTimeout(() => follow(evenMine), GESTURE_MS / 3);
      return;
    }
    if (view.from === sharing.self && !evenMine) return;
    setOwnTabs(view.codeTabs);
    const area = scroller.current;
    if (!area || Math.abs(area.scrollTop - view.top * scale) < 2) return;
    area.scrollTo?.({
      top: view.top * scale,
      behavior: prefersReducedMotion() ? 'auto' : 'smooth',
    });
  }, []);
  useEffect(() => () => window.clearTimeout(pending.current), []);

  // Nouvelle leçon : retour en haut, puis à la position partagée.
  useEffect(() => {
    if (scroller.current) scroller.current.scrollTop = 0;
    setOwnTabs([]);
    if (shownLesson.current === lesson.id) return;
    shownLesson.current = lesson.id;
    restoring.current = null;
    ratio.current = 0;
    remember.current?.(lesson.id, 0);
  }, [lesson.id]);
  // Sur petit écran, entrer en salle change la mise en page : la hauteur atteinte est gardée.
  const laidOut = useRef(sheetWidth);
  useLayoutEffect(() => {
    if (laidOut.current === sheetWidth) return;
    laidOut.current = sheetWidth;
    if (ratio.current) restoring.current = { lessonId: lesson.id, ratio: ratio.current };
  }, [sheetWidth, lesson.id]);
  useEffect(() => {
    const wanted = restoring.current;
    if (!wanted) return;
    // Une autre leçon, ou une page partagée, passe avant.
    if (wanted.lessonId !== lesson.id || latest.current.sharing?.view?.lessonId === lesson.id) {
      restoring.current = null;
      return;
    }
    const area = scroller.current;
    if (!area || !height || !box.height) return;
    if (wanted.until === undefined) {
      wanted.until = Date.now() + SETTLE_MS;
      window.clearTimeout(settled.current);
      settled.current = window.setTimeout(() => (restoring.current = null), SETTLE_MS);
    }
    area.scrollTop = wanted.ratio * height * scale;
    ratio.current = wanted.ratio;
  }, [height, scale, visible, box.height, lesson.id]);
  const sequence = sharing?.view?.seq;
  useEffect(() => follow(false), [sequence, follow]);
  // Un changement de taille ou de contenu (correction affichée) replace la page.
  useEffect(() => follow(true), [scale, height, visible, lesson.id, sharing?.control, follow]);

  const lead = !!sharing?.lead;
  const measured = box.height > 0;
  useEffect(() => {
    if (!lead || !measured) return;
    const timer = window.setTimeout(() => {
      const { sharing, scale } = latest.current;
      sharing?.onView({
        top: Math.max(0, (scroller.current?.scrollTop ?? 0) / scale),
        codeTabs: tabsRef.current,
      });
    }, LEAD_MS);
    return () => window.clearTimeout(timer);
  }, [lead, measured, lesson.id]);

  const tabs = {
    codeTabs: ownTabs,
    select: (index: number, code: boolean) => {
      if (sharing && !sharing.control) return;
      const next = code ? [...new Set([...ownTabs, index])] : ownTabs.filter((i) => i !== index);
      setOwnTabs(next);
      tabsRef.current = next;
      publish();
    },
  };

  // ---------- pointeur et surlignage ----------
  const pointer = useRef<CursorState['pointer']>(null);
  const cursorTimer = useRef<number>(undefined);
  const point = useCallback(() => {
    if (cursorTimer.current !== undefined) return;
    cursorTimer.current = window.setTimeout(() => {
      cursorTimer.current = undefined;
      const { sharing } = latest.current;
      if (!sharing?.control || !sheet.current) return;
      sharing.onCursor({ pointer: pointer.current, selection: selectionIn(sheet.current) });
    }, SEND_EVERY_MS);
  }, []);
  useEffect(() => () => window.clearTimeout(cursorTimer.current), []);
  const control = !!sharing?.control;
  useEffect(() => {
    if (!control) return;
    document.addEventListener('selectionchange', point);
    return () => document.removeEventListener('selectionchange', point);
  }, [control, point]);

  const highlighted = sharing?.cursors.find((cursor) => cursor.selection)?.selection;
  const start = highlighted?.start;
  const end = highlighted?.end;
  useEffect(() => {
    const highlights = typeof CSS !== 'undefined' ? CSS.highlights : undefined;
    if (!highlights || !sheet.current) return;
    const range =
      start === undefined || end === undefined ? null : rangeFor(sheet.current, { start, end });
    if (range) highlights.set('shared-selection', new Highlight(range));
    return () => void highlights.delete('shared-selection');
  }, [start, end, lesson.id, height]);

  // ---------- sections ----------
  const headings = () => [
    ...(sheet.current?.querySelectorAll<HTMLElement>('.prose-formeo :is(h2, h3, h4)') ?? []),
  ];
  const report = useRef(onSections);
  report.current = onSections;
  useEffect(() => {
    report.current?.(headings().map((heading) => heading.textContent ?? ''));
  }, [lesson.id, lesson.content]);
  useEffect(() => {
    const heading = jump && headings()[jump.index];
    if (!heading || !sheet.current) return;
    const offset = heading.getBoundingClientRect().top - sheet.current.getBoundingClientRect().top;
    // Le saut est un geste : il est partagé, même s'il dure.
    gesture(1200);
    scroller.current?.scrollTo?.({
      top: Math.max(0, offset - 12),
      behavior: prefersReducedMotion() ? 'auto' : 'smooth',
    });
  }, [jump]);

  const locked = !!sharing && !sharing.control;
  return (
    <div ref={container} className="flex h-full flex-col bg-surface">
      <div
        ref={scroller}
        role="region"
        aria-label="Page de la leçon"
        aria-readonly={locked || undefined}
        tabIndex={0}
        style={{ height: visible ?? '100%' }}
        className={`shrink-0 overflow-x-hidden bg-white ${locked ? 'overflow-y-hidden' : 'overflow-y-auto'}`}
        onScroll={() => {
          const area = scroller.current;
          if (area && height && !restoring.current) {
            ratio.current = Math.min(1, Math.max(0, area.scrollTop / (height * scale)));
            remember.current?.(lesson.id, ratio.current);
          }
          if (!sharing) return;
          // Sans la main, rien ne déplace la page (pas même le clavier).
          if (!sharing.control) return follow(true);
          if (!acting()) return;
          gesture(250);
          publish();
        }}
        // La page peut bouger avant que le geste soit annoncé : sa position est relue après lui.
        onWheel={moving}
        onTouchStart={() => gesture()}
        onTouchMove={moving}
        onKeyDown={(event) => {
          // Dans le test, les flèches et l'espace choisissent une réponse.
          const typing = (event.target as HTMLElement).closest('input, button, textarea');
          if (!typing && SCROLL_KEYS.has(event.key)) gesture();
        }}
        onPointerDown={(event) => {
          // Barre de défilement tirée à la souris.
          if (event.target === scroller.current && control) dragging.current = true;
          gesture();
        }}
      >
        <div
          className="relative mx-auto overflow-hidden"
          style={{ width: sheetWidth * scale, height: height * scale || undefined }}
        >
          <div
            className="absolute top-0 left-0 origin-top-left"
            style={{ width: sheetWidth, transform: `scale(${scale})` }}
            onPointerMove={(event) => {
              if (!control) return;
              const rect = event.currentTarget.getBoundingClientRect();
              pointer.current = {
                x: Math.max(0, (event.clientX - rect.left) / latest.current.scale),
                y: Math.max(0, (event.clientY - rect.top) / latest.current.scale),
              };
              point();
            }}
            onPointerLeave={() => {
              pointer.current = null;
              point();
            }}
          >
            {/* Le code passe à la ligne : un défilement horizontal ne serait pas partagé. */}
            <article
              ref={sheet}
              // En salle, une page intégrée ne reçoit pas le doigt : un glissement commencé
              // sur elle déplacerait la page sans que le geste soit connu, ni donc transmis.
              className={`space-y-6 pt-8 pb-40 [&_pre]:break-words [&_pre]:whitespace-pre-wrap ${sharing ? '[&_iframe]:pointer-events-none' : ''} ${sheetWidth < 560 ? 'px-4' : 'px-8'}`}
            >
              <header>
                <p className="chip">
                  {LESSON_TYPE_LABELS[lesson.type]} · {formatDuration(lesson.durationMinutes)}
                </p>
                <h2 className="mt-3 text-3xl font-extrabold">{lesson.title}</h2>
              </header>
              {lesson.videoUrl && (
                <a
                  href={lesson.videoUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="block font-semibold text-brand-600 underline"
                >
                  Ouvrir la vidéo de la leçon
                </a>
              )}
              {lesson.content && (
                <ExampleTabsContext.Provider value={tabs}>
                  <Markdown>{lesson.content}</Markdown>
                </ExampleTabsContext.Provider>
              )}
              {quiz}
              {footer}
            </article>
            {sharing?.cursors.map(
              (cursor, i) =>
                cursor.pointer && (
                  <span
                    key={cursor.userId}
                    aria-hidden
                    data-testid="pointeur"
                    className="pointer-events-none absolute z-10 flex items-start gap-1 transition-[left,top] duration-100"
                    style={{ left: cursor.pointer.x, top: cursor.pointer.y }}
                  >
                    <MousePointer2
                      className="size-5 text-white drop-shadow"
                      style={{ fill: COLORS[i % COLORS.length] }}
                    />
                    <span
                      className="mt-4 rounded px-1.5 py-0.5 text-xs font-bold whitespace-nowrap text-white"
                      style={{ backgroundColor: COLORS[i % COLORS.length] }}
                    >
                      {cursor.name}
                    </span>
                  </span>
                ),
            )}
          </div>
        </div>
      </div>
      {visible !== null && (
        <p
          className="flex shrink-0 items-center justify-center border-t border-dashed border-brand-300 px-4 text-xs text-muted"
          style={{ height: END_HEIGHT }}
        >
          <span className="truncate">
            Fin de la zone partagée
            <span className="max-md:hidden">
              {' '}
              : tous les participants voient exactement la page ci-dessus.
            </span>
          </span>
        </p>
      )}
    </div>
  );
}
