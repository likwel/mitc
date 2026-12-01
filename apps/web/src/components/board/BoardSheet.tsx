/**
 * La feuille d'une page : le dessin, et tous les gestes (écrire, gommer, poser des formes, les
 * déplacer, saisir du texte, faire défiler et zoomer). La page vient du parent ; chaque
 * changement lui est rendu.
 */
import type {
  BoardColor,
  BoardElement,
  BoardOp,
  BoardPage,
  ShapeElement,
  ShapeKind,
  StrokePart,
  TextElement,
} from '@formeo/shared';
import { Maximize, Move, Redo2, Undo2, ZoomIn, ZoomOut } from 'lucide-react';
import {
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import { flushSync } from 'react-dom';
import {
  BACKGROUND_INK,
  BACKGROUND_STEPS,
  boundsOf,
  clampView,
  createShape,
  drawBoard,
  fitRect,
  fitView,
  FONT_FAMILIES,
  hitTest,
  imageBounds,
  isFull,
  isLine,
  LABEL_SIZE,
  LINE_HEIGHT,
  loadHandwriting,
  newId,
  putOps,
  resize,
  resizeText,
  scrollbars,
  textWidth,
  toBoard,
  translate,
  visibleRect,
  zoomAt,
  type BoardView,
  type Point,
  type Scroll,
} from '../../lib/board';
import { ElementBar, type Patch } from './ElementBar';
import { button, divider, panel } from './ui';

export type Tool = 'select' | 'hand' | 'pen' | 'highlight' | 'text' | 'shape' | 'erase' | 'remove';

export interface Style {
  color: BoardColor;
  /** Épaisseur du trait. */
  width: number;
  /** Taille du texte au clavier. */
  textSize: number;
}

/** Ce qu'un geste annulera d'un coup. */
export interface Step {
  pageId: string;
  ops: BoardOp[];
}

/** La gomme manuelle et le surligneur sont plus larges que le stylo choisi. */
const ERASER_FACTOR = 5;
const HIGHLIGHT_FACTOR = 4;
/** Portée du doigt autour d'un trait, en points d'écran. */
const REACH = 10;
/** En deçà, un geste est un appui. */
const SLIP = 4;
/** Au-delà, le doigt écrit pour de bon : un second ne l'interrompt plus (paume posée). */
const WRITING_TRAVEL = 24;
/** Points d'image par point d'écran, au plus : net sans alourdir le dessin. */
const MAX_SHARPNESS = 2;
/** Place des barres flottantes : outils en haut, historique et zoom en bas. */
export const INSETS = { top: 56, bottom: 52 };
/** Pendant un défilement, les autres sont tenus au courant à ce rythme. */
const FOLLOW_EVERY_MS = 100;
const ZOOM_STEP = 1.25;

type Gesture = { pointer: number; view: BoardView; from: Point; screen: Point } & (
  | {
      kind: 'stroke';
      part: Omit<StrokePart, 'points'>;
      count: number;
      step: Step;
      /** Plus long trajet depuis l'appui, en points d'écran. */
      travel: number;
    }
  | { kind: 'remove'; step: Step; before: BoardPage['elements']; gone: Set<string> }
  | { kind: 'create'; id: string }
  | { kind: 'move'; original: BoardElement; moved: boolean }
  | { kind: 'resize'; original: ShapeElement | TextElement; handle: 'start' | 'end' }
  | { kind: 'pan' }
  | { kind: 'tap' }
);

/** Texte en cours de saisie : un texte libre, ou celui d'une forme, et les réglages changés. */
interface Writing {
  element: TextElement | ShapeElement;
  patch: Patch & { x?: number; y?: number };
  value: string;
}

export function BoardSheet({
  page,
  self,
  tool,
  shape,
  style,
  disabled,
  selected,
  history,
  onSelect,
  onTool,
  onOp,
  change,
  record,
  children,
}: {
  page: BoardPage;
  /** Mon identifiant dans la salle : mes défilements ne me déplacent pas. */
  self: number;
  tool: Tool;
  shape: ShapeKind;
  style: Style;
  disabled?: boolean;
  selected: string | null;
  history: { canUndo: boolean; canRedo: boolean; undo: () => void; redo: () => void };
  onSelect: (id: string | null) => void;
  onTool: (tool: Tool) => void;
  /** Transmet une opération, sans la retenir pour l'annulation. */
  onOp: (op: BoardOp) => void;
  /** Transmet une opération et retient de quoi l'annuler. */
  change: (op: BoardOp) => void;
  /** Retient un geste dont l'annulation se complète au fil de l'eau. */
  record: (step: Step) => void;
  /** Barre d'outils posée au-dessus de la feuille. */
  children: ReactNode;
}) {
  const area = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [box, setBox] = useState({ width: 0, height: 0 });
  /** La vue retenue pendant un tracé : elle ne bouge pas sous la main. */
  const [held, setHeld] = useState<BoardView | null>(null);
  /** Élément en cours de tracé ou de déplacement. */
  const [draft, setDraftState] = useState<BoardElement | null>(null);
  const draftRef = useRef<BoardElement | null>(null);
  const setDraft = (next: BoardElement | null) => {
    draftRef.current = next;
    setDraftState(next);
  };
  const gesture = useRef<Gesture | null>(null);
  /** Un stylet utilisé : la main posée sur l'écran n'écrit plus. */
  const penSeen = useRef(false);

  // La feuille remplit toute la place disponible.
  useEffect(() => {
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      const element = area.current;
      if (element) setBox({ width: element.clientWidth, height: element.clientHeight });
    });
    observer.observe(area.current!);
    return () => observer.disconnect();
  }, []);

  // ---------- vue : défilement et zoom ----------
  /** Ma vue, tant que je fais défiler ; sinon celle des autres, sinon la vue d'ensemble. */
  const [camera, setCamera] = useState<BoardView | null>(null);
  const shownView = page.focus
    ? fitRect(page.focus, box.width, box.height, INSETS)
    : fitView(page.elements, box.width, box.height, INSETS);
  const view = held ?? camera ?? shownView;
  // Quelqu'un d'autre fait défiler : je le suis.
  const focus = page.focus;
  useEffect(() => {
    if (focus && focus.from !== self) setCamera(null);
  }, [focus, self]);

  const sending = useRef<number>(undefined);
  const wanted = useRef<BoardView | null>(null);
  useEffect(() => () => window.clearTimeout(sending.current), []);
  const latest = useRef({ view, box, disabled, onOp, change, page });
  latest.current = { view, box, disabled, onOp, change, page };

  /** Prend cette vue, et la montre aux autres si j'ai la main. */
  const look = (next: BoardView) => {
    const { box } = latest.current;
    const held = clampView(next, box.width, box.height);
    latest.current.view = held;
    setCamera(held);
    wanted.current = held;
    if (latest.current.disabled || sending.current !== undefined) return;
    sending.current = window.setTimeout(() => {
      sending.current = undefined;
      const { box, page, onOp, disabled } = latest.current;
      if (disabled || !wanted.current || !box.width) return;
      const rect = visibleRect(wanted.current, box.width, box.height, INSETS);
      onOp({ type: 'view', pageId: page.id, rect });
    }, FOLLOW_EVERY_MS);
  };
  const lookRef = useRef(look);
  lookRef.current = look;

  const zoom = (factor: number) =>
    look(zoomAt(latest.current.view, [box.width / 2, box.height / 2], factor));
  /** Cadre tout ce qui est écrit, chez tout le monde si j'ai la main. */
  const overview = () => {
    window.clearTimeout(sending.current);
    sending.current = undefined;
    const { left, top, width, height } = imageBounds(page.elements);
    const rect = { x: left, y: top, w: width, h: height };
    if (disabled) return setCamera(fitRect(rect, box.width, box.height, INSETS));
    setCamera(null);
    onOp({ type: 'view', pageId: page.id, rect });
  };

  // Molette et pavé tactile : défilement ; avec Ctrl ou ⌘ : zoom autour du pointeur.
  useEffect(() => {
    const element = area.current!;
    const wheel = (event: WheelEvent) => {
      if ((event.target as HTMLElement).closest('[data-scrolls]')) return;
      event.preventDefault();
      const { view } = latest.current;
      const unit = event.deltaMode === 1 ? 16 : 1;
      if (event.ctrlKey || event.metaKey) {
        const bounds = element.getBoundingClientRect();
        const point: Point = [event.clientX - bounds.left, event.clientY - bounds.top];
        lookRef.current(zoomAt(view, point, Math.exp(-event.deltaY * unit * 0.004)));
        return;
      }
      const sideways = event.shiftKey && !event.deltaX;
      const dx = (sideways ? event.deltaY : event.deltaX) * unit;
      const dy = sideways ? 0 : event.deltaY * unit;
      lookRef.current({ ...view, x: view.x - dx, y: view.y - dy });
    };
    element.addEventListener('wheel', wheel, { passive: false });
    return () => element.removeEventListener('wheel', wheel);
  }, []);

  /** Barre d'espace maintenue : la souris déplace la feuille, quel que soit l'outil. */
  const space = useRef(false);
  useEffect(() => {
    const set = (down: boolean) => (event: KeyboardEvent) => {
      if (event.code !== 'Space') return;
      const target = event.target as HTMLElement;
      if (down && !area.current?.parentElement?.contains(target)) return;
      if (target.closest('input, textarea, button')) return;
      if (down) event.preventDefault();
      space.current = down;
    };
    const [down, up] = [set(true), set(false)];
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, []);

  /** Doigts posés : à deux, ils déplacent et zooment la feuille. */
  const touches = useRef(new Map<number, Point>());
  const pinch = useRef<{ view: BoardView; middle: Point; spread: number } | null>(null);
  const fingers = () => {
    const [a, b] = [...touches.current.values()] as [Point, Point];
    const bounds = area.current!.getBoundingClientRect();
    return {
      middle: [(a[0] + b[0]) / 2 - bounds.left, (a[1] + b[1]) / 2 - bounds.top] as Point,
      spread: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1,
    };
  };

  // ---------- saisie au clavier ----------
  const [writing, setWritingState] = useState<Writing | null>(null);
  const writingRef = useRef<Writing | null>(null);
  const setWriting = (next: Writing | null) => {
    writingRef.current = next;
    setWritingState(next);
  };
  const input = useRef<HTMLTextAreaElement>(null);

  /** Pose le texte saisi ; vide, un texte libre disparaît. */
  const commit = (select = false) => {
    const done = writingRef.current;
    if (!done) return;
    setWriting(null);
    const { page, change } = latest.current;
    const { element, patch, value } = done;
    const pageId = page.id;
    const existing = page.elements.find((e) => e.id === element.id);
    const text = value.replace(/\s+$/, '');
    if (element.kind === 'text' && !text.trim()) {
      if (existing) change({ type: 'delete', pageId, ids: [element.id] });
      return;
    }
    // L'élément a pu être changé par quelqu'un d'autre pendant la saisie.
    const base = (existing ?? element) as TextElement | ShapeElement;
    if (existing && base.text === text && !Object.keys(patch).length) return;
    change({ type: 'put', pageId, elements: [strip({ ...base, ...patch, text })] });
    if (select) onSelect(element.id);
  };
  const commitRef = useRef(commit);
  commitRef.current = commit;
  // Ardoise fermée ou page changée : la saisie n'est pas perdue.
  useEffect(() => () => commitRef.current(), []);
  // Main retirée : plus rien ne peut être posé.
  useEffect(() => {
    if (disabled) setWriting(null);
  }, [disabled]);
  // Un autre outil choisi : le texte est posé.
  useEffect(() => commitRef.current(), [tool]);

  const write = (element: TextElement | ShapeElement) => {
    onSelect(null);
    // Le champ est affiché et sélectionné pendant le geste : le clavier du téléphone s'ouvre.
    flushSync(() => setWriting({ element, patch: {}, value: element.text }));
    input.current?.focus({ preventScroll: true });
  };
  const edit = (element: BoardElement | undefined) => {
    if (element && element.kind !== 'stroke') write(element);
  };

  // ---------- dessin ----------
  const shown = draft ? [...page.elements.filter((e) => e.id !== draft.id), draft] : page.elements;
  const sharpness = Math.min(MAX_SHARPNESS, window.devicePixelRatio || 1);
  const pixels = {
    width: Math.round((box.width || 1) * sharpness),
    height: Math.round((box.height || 1) * sharpness),
  };
  const [fonts, setFonts] = useState(0);
  useEffect(() => {
    void loadHandwriting().then(() => setFonts(1));
  }, []);
  useEffect(() => {
    const context = canvas.current?.getContext('2d');
    if (!context) return;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, pixels.width, pixels.height);
    const zoom = view.scale * sharpness;
    context.setTransform(zoom, 0, 0, zoom, view.x * sharpness, view.y * sharpness);
    drawBoard(context, shown, writing?.element.id);
  }, [
    page.elements,
    draft,
    writing?.element.id,
    view.scale,
    view.x,
    view.y,
    pixels.width,
    pixels.height,
    sharpness,
    fonts,
  ]);

  // ---------- gestes ----------
  const pointAt = (event: { clientX: number; clientY: number }, view: BoardView) =>
    toBoard(event.clientX, event.clientY, canvas.current!.getBoundingClientRect(), view);
  const shapeStyle = (id: string) => ({ id, color: style.color, width: style.width });

  const eraseAt = (current: Extract<Gesture, { kind: 'remove' }>, point: Point) => {
    const left = page.elements.filter((element) => !current.gone.has(element.id));
    const hit = hitTest(left, point, REACH / current.view.scale);
    if (!hit) return;
    current.gone.add(hit.id);
    // Annuler rend tout ce que ce geste a retiré, chacun à sa place par rapport aux autres.
    const removed = current.before.filter((element) => current.gone.has(element.id));
    current.step.ops.splice(0, current.step.ops.length, ...putOps(page.id, removed));
    // Le premier élément retiré rend le geste annulable.
    if (current.gone.size === 1) record(current.step);
    onOp({ type: 'delete', pageId: page.id, ids: [hit.id] });
  };

  /** Un second doigt arrive : le premier ne voulait pas écrire. */
  const abandon = () => {
    const current = gesture.current;
    gesture.current = null;
    setDraft(null);
    setHeld(null);
    if (current?.kind === 'stroke') current.step.ops.forEach(onOp);
  };

  const down = (event: ReactPointerEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement;
    // La saisie et les barres posées sur la feuille ont leurs propres gestes.
    if (target.closest('[data-ui]')) return;
    if (event.pointerType === 'touch') {
      touches.current.set(event.pointerId, [event.clientX, event.clientY]);
      const current = gesture.current;
      if (current?.kind === 'stroke' && current.travel > WRITING_TRAVEL) return;
      if (touches.current.size === 2) {
        abandon();
        pinch.current = { view, ...fingers() };
        return;
      }
      if (touches.current.size > 2) return;
    }
    const middle = event.button === 1;
    if (gesture.current || (event.button > 0 && !middle)) return;
    const panning = disabled || tool === 'hand' || space.current || middle;
    if (event.pointerType === 'pen') penSeen.current = true;
    else if (event.pointerType === 'touch' && penSeen.current && !panning) return;
    event.preventDefault();
    // Toucher la feuille termine la saisie en cours.
    if (writingRef.current && !panning) return commit(true);
    event.currentTarget.setPointerCapture?.(event.pointerId);
    canvas.current?.focus({ preventScroll: true });
    const from = pointAt(event, view);
    const base = {
      pointer: event.pointerId,
      view,
      from,
      screen: [event.clientX, event.clientY] as Point,
    };
    if (panning) {
      gesture.current = { ...base, kind: 'pan' };
      return;
    }
    setHeld(view);
    const handle = target.dataset.handle as 'start' | 'end' | undefined;
    const chosen = page.elements.find((element) => element.id === selected);
    if (handle && chosen && chosen.kind !== 'stroke') {
      gesture.current = { ...base, kind: 'resize', original: chosen, handle };
    } else if (tool === 'pen' || tool === 'highlight' || tool === 'erase') {
      const erase = tool === 'erase';
      const factor = erase ? ERASER_FACTOR : tool === 'highlight' ? HIGHLIGHT_FACTOR : 1;
      const part = {
        id: newId(),
        color: style.color,
        width: Math.min(60, style.width * factor),
        erase,
        ...(tool === 'highlight' && { highlight: true }),
      };
      const step: Step = {
        pageId: page.id,
        ops: [{ type: 'delete', pageId: page.id, ids: [part.id] }],
      };
      record(step);
      gesture.current = { ...base, kind: 'stroke', part, count: 1, step, travel: 0 };
      onOp({ type: 'stroke', pageId: page.id, stroke: { ...part, points: [from] } });
    } else if (tool === 'remove') {
      const current = {
        ...base,
        kind: 'remove' as const,
        step: { pageId: page.id, ops: [] },
        before: page.elements,
        gone: new Set<string>(),
      };
      gesture.current = current;
      eraseAt(current, from);
    } else if (tool === 'select' || tool === 'text') {
      const hit = hitTest(page.elements, from, REACH / view.scale);
      // Avec l'outil texte, seuls les textes se saisissent ; une forme reçoit son libellé.
      const grabbed = tool === 'select' || hit?.kind === 'text' ? hit : undefined;
      onSelect(grabbed?.id ?? null);
      gesture.current = grabbed
        ? { ...base, kind: 'move', original: grabbed, moved: false }
        : { ...base, kind: 'tap' };
    } else {
      gesture.current = { ...base, kind: 'create', id: newId() };
    }
  };

  const move = (event: ReactPointerEvent) => {
    if (touches.current.has(event.pointerId)) {
      touches.current.set(event.pointerId, [event.clientX, event.clientY]);
      const start = pinch.current;
      if (start && touches.current.size >= 2) {
        const now = fingers();
        const zoomed = zoomAt(start.view, start.middle, now.spread / start.spread);
        look({
          ...zoomed,
          x: zoomed.x + now.middle[0] - start.middle[0],
          y: zoomed.y + now.middle[1] - start.middle[1],
        });
        return;
      }
    }
    const current = gesture.current;
    if (!current || current.pointer !== event.pointerId) return;
    const [x, y] = current.screen;
    if (current.kind === 'pan') {
      look({
        ...current.view,
        x: current.view.x + event.clientX - x,
        y: current.view.y + event.clientY - y,
      });
      return;
    }
    if (disabled) return;
    const point = pointAt(event, current.view);
    if (current.kind === 'stroke') {
      // Les positions intermédiaires rendent les courbes fidèles à la main.
      const native = event.nativeEvent;
      const all = native.getCoalescedEvents?.() ?? [];
      const points = (all.length ? all : [native]).map((e) => pointAt(e, current.view));
      if (isFull(current.count)) {
        current.part = { ...current.part, id: newId() };
        current.count = 0;
        const first = current.step.ops[0] as Extract<BoardOp, { type: 'delete' }>;
        first.ids.push(current.part.id);
      }
      current.count += points.length;
      current.travel = Math.max(current.travel, Math.hypot(event.clientX - x, event.clientY - y));
      onOp({ type: 'stroke', pageId: page.id, stroke: { ...current.part, points } });
    } else if (current.kind === 'remove') {
      eraseAt(current, point);
    } else if (current.kind === 'create') {
      setDraft(createShape(shape, current.from, point, shapeStyle(current.id)));
    } else if (current.kind === 'resize') {
      const { original, handle } = current;
      setDraft(
        original.kind === 'text' ? resizeText(original, point) : resize(original, handle, point),
      );
    } else if (current.kind === 'move') {
      current.moved ||= Math.hypot(event.clientX - x, event.clientY - y) > SLIP;
      if (current.moved) {
        setDraft(
          translate(current.original, point[0] - current.from[0], point[1] - current.from[1]),
        );
      }
    }
  };

  const up = (event: ReactPointerEvent) => {
    if (touches.current.delete(event.pointerId) && touches.current.size < 2) pinch.current = null;
    const current = gesture.current;
    if (!current || current.pointer !== event.pointerId) return;
    gesture.current = null;
    setHeld(null);
    const cancelled = event.type !== 'pointerup';
    const point = pointAt(event, current.view);
    const drawn = draftRef.current;
    setDraft(null);
    if (current.kind === 'create') {
      const made = cancelled
        ? drawn
        : createShape(shape, current.from, point, shapeStyle(current.id));
      if (!made) return;
      change({ type: 'put', pageId: page.id, elements: [strip(made)] });
      // Prête à être ajustée et annotée.
      onSelect(made.id);
      onTool('select');
    } else if ((current.kind === 'move' || current.kind === 'resize') && drawn) {
      change({ type: 'put', pageId: page.id, elements: [strip(drawn)] });
    } else if (current.kind === 'move' && tool === 'text' && !cancelled) {
      // Un appui sans déplacement : on corrige le texte.
      edit(current.original);
    } else if (current.kind === 'tap' && tool === 'text' && !cancelled) {
      const hit = hitTest(page.elements, current.from, REACH / current.view.scale);
      if (hit && hit.kind !== 'stroke') return write(hit);
      write({
        kind: 'text',
        id: newId(),
        x: current.from[0],
        y: current.from[1] - (style.textSize * LINE_HEIGHT) / 2,
        text: '',
        color: style.color,
        size: style.textSize,
      });
    }
  };

  // ---------- sélection ----------
  const chosen = shown.find((element) => element.id === selected);
  const onScreen = ([x, y]: Point) => ({
    left: view.x + x * view.scale,
    top: view.y + y * view.scale,
  });
  const frame = () => {
    const { left, top, right, bottom } = boundsOf(chosen!);
    return {
      ...onScreen([left, top]),
      width: (right - left) * view.scale,
      height: (bottom - top) * view.scale,
    };
  };
  const handles = (): [handle: 'start' | 'end', name: string, point: Point][] => {
    if (chosen?.kind === 'text') {
      const { right, bottom } = boundsOf(chosen);
      return [['end', 'Changer la taille du texte', [right, bottom]]];
    }
    if (chosen?.kind !== 'shape') return [];
    const end: Point = [chosen.x + chosen.w, chosen.y + chosen.h];
    return isLine(chosen.shape)
      ? [
          ['start', 'Déplacer le début', [chosen.x, chosen.y]],
          ['end', 'Déplacer la fin', end],
        ]
      : [['end', 'Redimensionner', end]];
  };
  const restyle = (patch: Patch) => {
    if (!chosen) return;
    change({ type: 'put', pageId: page.id, elements: [{ ...strip(chosen), ...patch }] });
  };
  const remove = (id: string) => {
    change({ type: 'delete', pageId: page.id, ids: [id] });
    onSelect(null);
  };
  const duplicate = () => {
    if (!chosen) return;
    const copy = { ...translate(strip(chosen), 24, 24), id: newId() };
    change({ type: 'put', pageId: page.id, elements: [copy] });
    onSelect(copy.id);
  };

  // ---------- champ de saisie ----------
  const edited =
    writing && ({ ...writing.element, ...writing.patch } as TextElement | ShapeElement);
  /** Déplacement du texte pendant sa saisie, par sa poignée. */
  const dragging = useRef<{ pointer: number; from: Point; origin: Point } | null>(null);
  const field = () => {
    if (!writing || !edited) return null;
    const { value } = writing;
    const label = edited.kind === 'shape';
    const size = edited.kind === 'shape' ? LABEL_SIZE : edited.size;
    const look = edited.kind === 'text' ? { bold: edited.bold, font: edited.font } : {};
    // Au moins 16 points : en deçà, certains téléphones agrandissent la page.
    const font = Math.max(16, size * view.scale);
    const lines = value.split('\n');
    const longest = Math.max(...lines.map((line) => textWidth(line, size, look)));
    const width = Math.max((longest + size * 2) * (font / size), 140);
    const place =
      edited.kind === 'shape'
        ? onScreen([edited.x + edited.w / 2, edited.y + edited.h / 2])
        : onScreen([edited.x, edited.y]);
    return (
      <>
        <textarea
          ref={input}
          data-ui
          data-scrolls
          aria-label={label ? 'Texte de la forme' : 'Texte à écrire'}
          placeholder="Écrire…"
          wrap="off"
          rows={lines.length}
          maxLength={1000}
          value={value}
          onChange={(event) => setWriting({ ...writing, value: event.target.value })}
          onBlur={() => commit()}
          onKeyDown={(event) => {
            // Les raccourcis de l'ardoise ne s'appliquent pas à la saisie.
            event.stopPropagation();
            if (
              event.key === 'Escape' ||
              (event.key === 'Enter' && (event.ctrlKey || event.metaKey))
            ) {
              event.preventDefault();
              commit(true);
            }
          }}
          className={`absolute z-10 resize-none overflow-hidden rounded-md border border-dashed border-brand-500 bg-white/90 p-0 outline-none ${label ? '-translate-1/2 text-center' : ''}`}
          style={{
            ...place,
            width,
            fontFamily: FONT_FAMILIES[look.font ?? 'hand'],
            fontWeight: look.bold ? 700 : 400,
            fontSize: font,
            lineHeight: LINE_HEIGHT,
            color: edited.color,
          }}
        />
        {edited.kind === 'text' && (
          <button
            type="button"
            data-ui
            aria-label="Déplacer le texte"
            title="Déplacer le texte"
            className="absolute z-20 flex size-7 -translate-x-full -translate-y-full cursor-move touch-none items-center justify-center rounded-full bg-brand-600 text-white shadow-lift"
            style={place}
            onPointerDown={(event) => {
              // La saisie continue : le champ garde le curseur.
              event.preventDefault();
              event.currentTarget.setPointerCapture?.(event.pointerId);
              dragging.current = {
                pointer: event.pointerId,
                from: [event.clientX, event.clientY],
                origin: [edited.x, edited.y],
              };
            }}
            onPointerMove={(event) => {
              const drag = dragging.current;
              if (drag?.pointer !== event.pointerId) return;
              const moved = translate(
                { ...edited, x: drag.origin[0], y: drag.origin[1] },
                (event.clientX - drag.from[0]) / view.scale,
                (event.clientY - drag.from[1]) / view.scale,
              );
              setWriting({ ...writing, patch: { ...writing.patch, x: moved.x, y: moved.y } });
            }}
            onPointerUp={() => (dragging.current = null)}
            onPointerCancel={() => (dragging.current = null)}
          >
            <Move className="size-4" aria-hidden />
          </button>
        )}
      </>
    );
  };

  // ---------- fond et barres de défilement ----------
  const background = page.background ?? 'dots';
  const pattern = () => {
    let step = BACKGROUND_STEPS[background] * view.scale;
    if (!step) return {};
    // De loin, le motif s'espace au lieu de griser la feuille.
    while (step < 12) step *= 2;
    const line = (angle: string) =>
      `linear-gradient(${angle}, ${BACKGROUND_INK} 1px, transparent 1px)`;
    return {
      backgroundImage:
        background === 'dots'
          ? `radial-gradient(circle at 1px 1px, ${BACKGROUND_INK} 1.2px, transparent 1.4px)`
          : background === 'grid'
            ? `${line('to bottom')}, ${line('to right')}`
            : line('to bottom'),
      backgroundSize: `${step}px ${step}px`,
      backgroundPosition: `${view.x}px ${view.y}px`,
    };
  };

  const bars = scrollbars(page.elements, view, box.width, box.height, INSETS);
  const sliding = useRef<{ pointer: number; from: number; view: BoardView; span: number } | null>(
    null,
  );
  const scrollbar = (axis: 'x' | 'y', bar: Scroll | null) => {
    if (!bar) return null;
    const across = axis === 'x';
    return (
      <div
        data-ui
        className={`absolute rounded-full bg-brand-950/5 ${across ? 'right-5 bottom-0.5 left-2 h-2.5' : 'top-16 right-0.5 bottom-5 w-2.5'}`}
      >
        <div
          role="scrollbar"
          aria-label={across ? 'Défilement horizontal' : 'Défilement vertical'}
          aria-orientation={across ? 'horizontal' : 'vertical'}
          aria-valuenow={Math.round((bar.start / Math.max(0.001, 1 - bar.size)) * 100)}
          aria-valuemin={0}
          aria-valuemax={100}
          className={`absolute cursor-grab touch-none rounded-full bg-brand-600/45 hover:bg-brand-600/70 ${across ? 'inset-y-0 min-w-8' : 'inset-x-0 min-h-8'}`}
          style={{
            [across ? 'left' : 'top']: `${bar.start * 100}%`,
            [across ? 'width' : 'height']: `${bar.size * 100}%`,
          }}
          onPointerDown={(event) => {
            event.preventDefault();
            event.currentTarget.setPointerCapture?.(event.pointerId);
            sliding.current = {
              pointer: event.pointerId,
              from: across ? event.clientX : event.clientY,
              view,
              span: bar.span,
            };
          }}
          onPointerMove={(event) => {
            const slide = sliding.current;
            if (slide?.pointer !== event.pointerId) return;
            const track = event.currentTarget.parentElement!;
            const length = (across ? track.clientWidth : track.clientHeight) || 1;
            const moved = (across ? event.clientX : event.clientY) - slide.from;
            const shift = (moved / length) * slide.span * slide.view.scale;
            look({ ...slide.view, [axis]: slide.view[axis] - shift });
          }}
          onPointerUp={() => (sliding.current = null)}
          onPointerCancel={() => (sliding.current = null)}
        />
      </div>
    );
  };

  const cursor =
    disabled || tool === 'hand'
      ? 'cursor-grab active:cursor-grabbing'
      : tool === 'select'
        ? 'cursor-default'
        : tool === 'text'
          ? 'cursor-text'
          : tool === 'remove'
            ? 'cursor-pointer'
            : 'cursor-crosshair';

  return (
    <div
      ref={area}
      className="relative min-h-0 flex-1 overflow-hidden bg-white"
      style={pattern()}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onLostPointerCapture={up}
      onDoubleClick={(event) => {
        if (disabled || tool !== 'select') return;
        if ((event.target as HTMLElement).closest('[data-ui]')) return;
        edit(hitTest(page.elements, pointAt(event, view), REACH / view.scale));
      }}
      onContextMenu={(event) => event.preventDefault()}
    >
      <canvas
        ref={canvas}
        width={pixels.width}
        height={pixels.height}
        role="img"
        tabIndex={0}
        aria-label={`Tableau à main levée « ${page.name} » : ${page.elements.length} élément(s)`}
        // « touch-none » : le doigt écrit au lieu de faire défiler la page.
        className={`absolute inset-0 size-full touch-none select-none ${cursor}`}
      />
      {chosen && !writing && !disabled && (
        <>
          <div
            aria-hidden
            data-testid="selection"
            className="pointer-events-none absolute rounded border-2 border-dashed border-brand-500"
            style={frame()}
          />
          {handles().map(([handle, name, point]) => (
            <button
              key={handle}
              type="button"
              data-handle={handle}
              aria-label={name}
              title={name}
              className="absolute size-6 -translate-1/2 cursor-nwse-resize touch-none rounded-full border-2 border-brand-600 bg-white shadow-card"
              style={onScreen(point)}
            />
          ))}
        </>
      )}
      {field()}
      {scrollbar('x', bars.x)}
      {scrollbar('y', bars.y)}
      {/* Outils, puis réglages de l'élément : au-dessus de la feuille. */}
      <div className="pointer-events-none absolute inset-x-0 top-2 z-30 flex flex-col items-center gap-1.5 *:pointer-events-auto">
        {children}
        {edited ? (
          <ElementBar
            element={edited}
            writing
            onChange={(patch) =>
              setWriting({ ...writing!, patch: { ...writing!.patch, ...patch } })
            }
            onDelete={() => {
              const { id } = edited;
              setWriting(null);
              if (page.elements.some((e) => e.id === id)) remove(id);
            }}
            onDone={() => commit(true)}
          />
        ) : (
          chosen &&
          !disabled && (
            <ElementBar
              element={chosen}
              onChange={restyle}
              onEdit={() => edit(chosen)}
              onDuplicate={duplicate}
              onDelete={() => remove(chosen.id)}
            />
          )
        )}
      </div>
      <div
        data-ui
        role="toolbar"
        aria-label="Historique et zoom"
        className={`${panel} absolute bottom-3 left-2 z-30 sm:right-20 sm:left-auto`}
      >
        <button
          type="button"
          className={button}
          aria-label="Annuler"
          title="Annuler (Ctrl + Z)"
          disabled={disabled || !history.canUndo}
          onClick={history.undo}
        >
          <Undo2 className="size-4" aria-hidden />
        </button>
        <button
          type="button"
          className={button}
          aria-label="Rétablir"
          title="Rétablir (Ctrl + Maj + Z)"
          disabled={disabled || !history.canRedo}
          onClick={history.redo}
        >
          <Redo2 className="size-4" aria-hidden />
        </button>
        <span aria-hidden className={divider} />
        <button
          type="button"
          className={button}
          aria-label="Dézoomer"
          title="Dézoomer (Ctrl + molette)"
          onClick={() => zoom(1 / ZOOM_STEP)}
        >
          <ZoomOut className="size-4" aria-hidden />
        </button>
        <output aria-label="Zoom" className="w-11 text-center text-xs font-bold tabular-nums">
          {Math.round(view.scale * 100)} %
        </output>
        <button
          type="button"
          className={button}
          aria-label="Zoomer"
          title="Zoomer (Ctrl + molette)"
          onClick={() => zoom(ZOOM_STEP)}
        >
          <ZoomIn className="size-4" aria-hidden />
        </button>
        <button
          type="button"
          className={button}
          aria-label="Voir tout"
          title="Voir tout"
          onClick={overview}
        >
          <Maximize className="size-4" aria-hidden />
        </button>
      </div>
    </div>
  );
}

/** Un élément sans son auteur, tel qu'on le transmet. */
export function strip<T extends BoardElement>(element: T): T {
  const copy = { ...element } as T & { from?: number };
  delete copy.from;
  return copy;
}
