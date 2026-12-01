/** L'ardoise côté navigateur : géométrie, dessin et fichiers, sans état. */
import {
  BOARD_HEIGHT,
  BOARD_MARGIN,
  BOARD_WIDTH,
  boardFileSchema,
  MAX_ELEMENTS_PER_SEND,
  MAX_STROKE_POINTS,
  MAX_TEXT_SIZE,
  MIN_TEXT_SIZE,
  type BoardBackground,
  type BoardElement,
  type BoardFile,
  type BoardOp,
  type BoardPage,
  type BoardRect,
  type ShapeElement,
  type ShapeKind,
  type TextElement,
  type TextFont,
} from '@formeo/shared';

export type Point = [number, number];
export interface Bounds {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** L'écriture au clavier, à la main elle aussi. */
export const HANDWRITING = '"Caveat Variable", cursive';
export const FONT_FAMILIES: Record<TextFont, string> = {
  hand: HANDWRITING,
  sans: '"Source Sans 3 Variable", sans-serif',
  mono: 'ui-monospace, Menlo, Consolas, monospace',
};
/** Tailles proposées par les boutons « plus grand » et « plus petit ». */
export const TEXT_SIZES = [18, 22, 26, 32, 36, 44, 52, 64, 80, 96, 128, 160];
/** Échelles extrêmes de la vue. */
export const MIN_SCALE = 0.05;
export const MAX_SCALE = 4;
/** Taille du texte écrit dans une forme. */
export const LABEL_SIZE = 30;
export const LINE_HEIGHT = 1.15;
/** En deçà, un appui pose la forme à sa taille habituelle. */
const TINY = 8;
const SMALLEST = 20;

export const newId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

const round = (value: number) => Math.round(value * 10) / 10;
const within = (value: number, size: number) =>
  round(Math.max(-BOARD_MARGIN, Math.min(size + BOARD_MARGIN, value)));
const placeX = (value: number) => within(value, BOARD_WIDTH);
const placeY = (value: number) => within(value, BOARD_HEIGHT);

// ---------- texte ----------
let measurer: CanvasRenderingContext2D | null | undefined;

type Lettering = { size: number; bold?: boolean; font?: TextFont };

export const fontOf = ({ size, bold, font = 'hand' }: Lettering) =>
  `${bold ? '700 ' : ''}${size}px ${FONT_FAMILIES[font]}`;

export function textWidth(text: string, size: number, style: Omit<Lettering, 'size'> = {}): number {
  measurer ??= document.createElement('canvas').getContext('2d');
  // Sans moyen de mesurer : une estimation.
  if (!measurer) return text.length * size * 0.45;
  measurer.font = fontOf({ ...style, size });
  return measurer.measureText(text).width;
}

/** Les lignes d'un texte, coupées entre les mots pour tenir dans la largeur. */
export function wrap(text: string, width: number, size: number): string[] {
  return text.split('\n').flatMap((paragraph) => {
    const lines: string[] = [];
    let line = '';
    for (const word of paragraph.split(' ')) {
      const longer = line ? `${line} ${word}` : word;
      if (line && textWidth(longer, size) > width) {
        lines.push(line);
        line = word;
      } else line = longer;
    }
    return [...lines, line];
  });
}

/** Attend les polices : sans elles, le dessin emploierait une écriture ordinaire. */
export const loadHandwriting = () =>
  Promise.all(
    [HANDWRITING, FONT_FAMILIES.sans].map((family) =>
      document.fonts?.load(`${LABEL_SIZE}px ${family}`).catch(() => []),
    ),
  );

// ---------- formes ----------
export const isLine = (shape: ShapeKind) => shape === 'line' || shape === 'arrow';
const isRegular = (shape: ShapeKind) => shape === 'square' || shape === 'circle';

/** Les sommets d'une forme : de quoi la dessiner comme la toucher. */
export function outline({ shape, x, y, w, h }: ShapeElement): Point[] {
  const right = x + w;
  const bottom = y + h;
  const cx = x + w / 2;
  const cy = y + h / 2;
  const arc = (px: number, py: number, rx: number, ry: number, from: number, turn: number) =>
    Array.from({ length: 33 }, (_, i): Point => {
      const angle = from + (turn * i) / 32;
      return [px + rx * Math.cos(angle), py + ry * Math.sin(angle)];
    });
  switch (shape) {
    case 'line':
    case 'arrow':
      return [
        [x, y],
        [right, bottom],
      ];
    case 'circle':
    case 'ellipse':
      return [
        ...arc(cx, cy, w / 2, h / 2, 0, Math.PI),
        ...arc(cx, cy, w / 2, h / 2, Math.PI, Math.PI),
      ];
    case 'pill': {
      const r = Math.min(w, h) / 2;
      return w >= h
        ? [
            ...arc(right - r, cy, r, r, -Math.PI / 2, Math.PI),
            ...arc(x + r, cy, r, r, Math.PI / 2, Math.PI),
          ]
        : [...arc(cx, bottom - r, r, r, 0, Math.PI), ...arc(cx, y + r, r, r, Math.PI, Math.PI)];
    }
    case 'diamond':
      return [
        [cx, y],
        [right, cy],
        [cx, bottom],
        [x, cy],
      ];
    case 'parallelogram': {
      const lean = Math.min(h / 2, w / 4);
      return [
        [x + lean, y],
        [right, y],
        [right - lean, bottom],
        [x, bottom],
      ];
    }
    case 'triangle':
      return [
        [cx, y],
        [right, bottom],
        [x, bottom],
      ];
    default:
      return [
        [x, y],
        [right, y],
        [right, bottom],
        [x, bottom],
      ];
  }
}

/** La forme tracée d'un point à un autre ; un simple appui la pose à sa taille habituelle. */
export function createShape(
  shape: ShapeKind,
  from: Point,
  to: Point,
  style: { id: string; color: ShapeElement['color']; width: number },
): ShapeElement {
  let [dx, dy] = [to[0] - from[0], to[1] - from[1]];
  let [x, y] = from;
  if (Math.abs(dx) < TINY && Math.abs(dy) < TINY) {
    [dx, dy] = isLine(shape) ? [140, 0] : isRegular(shape) ? [110, 110] : [170, 100];
    x -= dx / 2;
    y -= dy / 2;
  } else if (!isLine(shape)) {
    if (isRegular(shape)) {
      const side = Math.max(Math.abs(dx), Math.abs(dy));
      [dx, dy] = [side * (Math.sign(dx) || 1), side * (Math.sign(dy) || 1)];
    }
    x = Math.min(x, x + dx);
    y = Math.min(y, y + dy);
    [dx, dy] = [Math.max(SMALLEST, Math.abs(dx)), Math.max(SMALLEST, Math.abs(dy))];
  }
  return {
    kind: 'shape',
    shape,
    ...style,
    x: placeX(x),
    y: placeY(y),
    w: round(dx),
    h: round(dy),
    text: '',
  };
}

/** Tire une poignée : un bout d'une ligne, ou le coin bas droit d'une forme. */
export function resize(element: ShapeElement, handle: 'start' | 'end', to: Point): ShapeElement {
  const [px, py] = [placeX(to[0]), placeY(to[1])];
  if (isLine(element.shape)) {
    if (handle === 'end') return { ...element, w: round(px - element.x), h: round(py - element.y) };
    return {
      ...element,
      x: px,
      y: py,
      w: round(element.x + element.w - px),
      h: round(element.y + element.h - py),
    };
  }
  let w = Math.max(SMALLEST, px - element.x);
  let h = Math.max(SMALLEST, py - element.y);
  if (isRegular(element.shape)) w = h = Math.max(w, h);
  return { ...element, w: round(w), h: round(h) };
}

export function translate<T extends BoardElement>(element: T, dx: number, dy: number): T {
  if (element.kind === 'stroke') {
    return {
      ...element,
      points: element.points.map(([x, y]): Point => [placeX(x + dx), placeY(y + dy)]),
    };
  }
  return { ...element, x: placeX(element.x + dx), y: placeY(element.y + dy) };
}

// ---------- emprise et toucher ----------
const around = (points: Point[], pad: number): Bounds => {
  const bounds = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity };
  for (const [x, y] of points) {
    bounds.left = Math.min(bounds.left, x - pad);
    bounds.top = Math.min(bounds.top, y - pad);
    bounds.right = Math.max(bounds.right, x + pad);
    bounds.bottom = Math.max(bounds.bottom, y + pad);
  }
  return bounds;
};

const textBounds = ({ x, y, text, size, bold, font }: TextElement): Bounds => {
  const lines = text.split('\n');
  return {
    left: x,
    top: y,
    right: x + Math.max(...lines.map((line) => textWidth(line, size, { bold, font }))),
    bottom: y + lines.length * size * LINE_HEIGHT,
  };
};

/** Tire le coin d'un texte : sa taille suit la distance à son origine. */
export function resizeText(element: TextElement, [px, py]: Point): TextElement {
  const { right, bottom } = textBounds(element);
  const before = Math.hypot(right - element.x, bottom - element.y) || 1;
  const after = Math.hypot(Math.max(0, px - element.x), Math.max(0, py - element.y));
  const size = Math.round((element.size * after) / before);
  return { ...element, size: Math.max(MIN_TEXT_SIZE, Math.min(MAX_TEXT_SIZE, size)) };
}

/** Le rectangle occupé ; « thick » compte aussi l'épaisseur du trait. */
export function boundsOf(element: BoardElement, thick = true): Bounds {
  if (element.kind === 'text') return textBounds(element);
  const points = element.kind === 'stroke' ? element.points : outline(element);
  return around(points, thick ? element.width / 2 : 0);
}

function distance([px, py]: Point, [ax, ay]: Point, [bx, by]: Point): number {
  const [dx, dy] = [bx - ax, by - ay];
  const length = dx * dx + dy * dy;
  const t = length ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / length)) : 0;
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}

const near = (point: Point, line: Point[], reach: number, closed: boolean) =>
  line.some((a, i) => {
    const b = line[i + 1] ?? (closed ? line[0]! : line.length === 1 ? a : undefined);
    return !!b && distance(point, a, b) <= reach;
  });

function inside([x, y]: Point, polygon: Point[]): boolean {
  let odd = false;
  polygon.forEach(([ax, ay], i) => {
    const [bx, by] = polygon.at(i - 1)!;
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) odd = !odd;
  });
  return odd;
}

/**
 * L'élément visé : le plus haut dont le tracé est sous le doigt ; à défaut, la forme qui
 * contient le point. Un grand cadre ne prend donc pas la place de ce qu'il entoure.
 */
export function hitTest<T extends BoardElement>(
  elements: T[],
  point: Point,
  reach: number,
): T | undefined {
  const topDown = [...elements].reverse();
  const touched = topDown.find((element) => {
    // La gomme manuelle ne laisse rien à saisir.
    if (element.kind === 'stroke') {
      return !element.erase && near(point, element.points, element.width / 2 + reach, false);
    }
    if (element.kind === 'shape') {
      return near(point, outline(element), element.width / 2 + reach, !isLine(element.shape));
    }
    const { left, top, right, bottom } = textBounds(element);
    return (
      point[0] >= left - reach &&
      point[0] <= right + reach &&
      point[1] >= top - reach &&
      point[1] <= bottom + reach
    );
  });
  return (
    touched ??
    topDown.find((e) => e.kind === 'shape' && !isLine(e.shape) && inside(point, outline(e)))
  );
}

// ---------- vue ----------
/** Placement de la feuille sur un écran : échelle, et position de l'origine. */
export interface BoardView {
  scale: number;
  x: number;
  y: number;
}

/** Bords de l'écran occupés par les barres d'outils : le dessin se place entre eux. */
export interface Insets {
  top: number;
  bottom: number;
}
const FLUSH: Insets = { top: 0, bottom: 0 };

const visible = (element: BoardElement) => !(element.kind === 'stroke' && element.erase);

const clampScale = (scale: number) => Math.max(MIN_SCALE, Math.min(MAX_SCALE, scale));

/** La vue qui montre ce rectangle en entier, centré. */
export function fitRect(rect: BoardRect, width: number, height: number, insets = FLUSH): BoardView {
  // Place pas encore mesurée : l'origine, à l'échelle 1.
  if (!width || !height) return { scale: 1, x: 0, y: 0 };
  const room = Math.max(1, height - insets.top - insets.bottom);
  const scale = clampScale(Math.min(width / rect.w, room / rect.h));
  return {
    scale,
    x: width / 2 - (rect.x + rect.w / 2) * scale,
    y: insets.top + room / 2 - (rect.y + rect.h / 2) * scale,
  };
}

/** La partie de la feuille que montre cette vue. */
export const visibleRect = (
  { scale, x, y }: BoardView,
  width: number,
  height: number,
  insets = FLUSH,
): BoardRect => ({
  x: -x / scale,
  y: (insets.top - y) / scale,
  w: width / scale,
  h: Math.max(1, height - insets.top - insets.bottom) / scale,
});

/**
 * Vue d'ensemble : la zone centrale tient entre les barres d'outils, et la vue ne recule que si
 * quelque chose sort de l'écran. Qui écrit, jusqu'aux bords, ne voit donc pas sa page bouger, et
 * personne ne manque ce qui vient d'un écran plus grand.
 */
export function fitView(
  elements: BoardElement[],
  width: number,
  height: number,
  insets = FLUSH,
): BoardView {
  // Place pas encore mesurée : l'origine, à l'échelle 1.
  if (!width || !height) return { scale: 1, x: 0, y: 0 };
  const [cx, cy] = [BOARD_WIDTH / 2, BOARD_HEIGHT / 2];
  // Étendue à montrer de part et d'autre du centre.
  let [aside, above, below] = [cx, cy, cy];
  for (const element of elements.filter(visible)) {
    const { left, top, right, bottom } = boundsOf(element, false);
    aside = Math.max(aside, cx - left, right - cx);
    above = Math.max(above, cy - top);
    below = Math.max(below, bottom - cy);
  }
  const room = Math.max(1, height - insets.top - insets.bottom);
  const middle = insets.top + room / 2;
  const scale = clampScale(
    Math.min(width / (2 * aside), room / BOARD_HEIGHT, middle / above, (height - middle) / below),
  );
  return { scale, x: width / 2 - cx * scale, y: middle - cy * scale };
}

/** Zoome en gardant sous le doigt le point visé (en points d'écran). */
export function zoomAt(view: BoardView, [px, py]: Point, factor: number): BoardView {
  const scale = clampScale(view.scale * factor);
  const ratio = scale / view.scale;
  return { scale, x: px - (px - view.x) * ratio, y: py - (py - view.y) * ratio };
}

/** Empêche de se perdre : le centre de l'écran reste sur la zone où l'on peut écrire. */
export function clampView(view: BoardView, width: number, height: number): BoardView {
  const keep = (origin: number, screen: number, size: number) => {
    const centre = (screen / 2 - origin) / view.scale;
    const held = Math.max(-BOARD_MARGIN, Math.min(size + BOARD_MARGIN, centre));
    return screen / 2 - held * view.scale;
  };
  return {
    scale: view.scale,
    x: keep(view.x, width, BOARD_WIDTH),
    y: keep(view.y, height, BOARD_HEIGHT),
  };
}

export interface Scroll {
  /** Début et longueur du curseur, de 0 à 1. */
  start: number;
  size: number;
  /** Longueur totale parcourue, en dimensions logiques. */
  span: number;
}

/** Les barres de défilement, seulement dans les directions où quelque chose dépasse. */
export function scrollbars(
  elements: BoardElement[],
  view: BoardView,
  width: number,
  height: number,
  insets = FLUSH,
): { x: Scroll | null; y: Scroll | null } {
  if (!width || !height) return { x: null, y: null };
  const content = { left: 0, top: 0, right: BOARD_WIDTH, bottom: BOARD_HEIGHT };
  for (const element of elements.filter(visible)) {
    const bounds = boundsOf(element);
    content.left = Math.min(content.left, bounds.left);
    content.top = Math.min(content.top, bounds.top);
    content.right = Math.max(content.right, bounds.right);
    content.bottom = Math.max(content.bottom, bounds.bottom);
  }
  const shown = visibleRect(view, width, height, insets);
  const bar = (from: number, to: number, start: number, length: number): Scroll | null => {
    if (from >= start - 1 && to <= start + length + 1) return null;
    const min = Math.min(from, start);
    const span = Math.max(to, start + length) - min;
    return { start: (start - min) / span, size: length / span, span };
  };
  return {
    x: bar(content.left, content.right, shown.x, shown.w),
    y: bar(content.top, content.bottom, shown.y, shown.h),
  };
}

/** Un point de l'écran en dimensions logiques. */
export function toBoard(
  x: number,
  y: number,
  frame: { left: number; top: number },
  view: BoardView,
): Point {
  return [
    placeX((x - frame.left - view.x) / view.scale),
    placeY((y - frame.top - view.y) / view.scale),
  ];
}

/** Un trait trop long continue dans un second. */
export const isFull = (points: number) => points >= MAX_STROKE_POINTS - 50;

// ---------- dessin ----------
function drawShape(context: CanvasRenderingContext2D, element: ShapeElement, labelled: boolean) {
  const points = outline(element);
  context.beginPath();
  context.moveTo(...points[0]!);
  for (const point of points.slice(1)) context.lineTo(...point);
  if (!isLine(element.shape)) {
    context.closePath();
    if (element.fill) {
      context.globalAlpha = 0.18;
      context.fill();
      context.globalAlpha = 1;
    }
  }
  context.stroke();
  const { x, y, w, h, shape, width, text } = element;
  if (shape === 'arrow') {
    const angle = Math.atan2(h, w);
    const length = 14 + width * 2;
    context.beginPath();
    for (const side of [-0.45, 0.45]) {
      context.moveTo(x + w, y + h);
      context.lineTo(
        x + w - length * Math.cos(angle + side),
        y + h - length * Math.sin(angle + side),
      );
    }
    context.stroke();
  }
  if (!text || !labelled) return;
  const line = isLine(shape);
  const lines = wrap(text, line ? 600 : Math.max(60, w * 0.85), LABEL_SIZE);
  const step = LABEL_SIZE * LINE_HEIGHT;
  context.font = `${LABEL_SIZE}px ${HANDWRITING}`;
  context.textAlign = 'center';
  // Le texte d'une flèche s'écrit au-dessus d'elle.
  const top = y + h / 2 - (line ? lines.length * step + width : (lines.length * step) / 2);
  lines.forEach((value, i) => context.fillText(value, x + w / 2, top + i * step));
}

/** Dessine les éléments ; la feuille doit être vide, et le repère déjà placé. */
export function drawBoard(
  context: CanvasRenderingContext2D,
  elements: BoardElement[],
  /** Élément dont le texte est en cours de saisie : il n'est pas dessiné dessous. */
  writing?: string,
) {
  context.lineCap = context.lineJoin = 'round';
  context.textBaseline = 'top';
  for (const element of elements) {
    // La gomme manuelle retire ce qui est dessous.
    context.globalCompositeOperation =
      element.kind === 'stroke' && element.erase ? 'destination-out' : 'source-over';
    context.strokeStyle = context.fillStyle = element.color;
    context.globalAlpha = element.kind === 'stroke' && element.highlight ? 0.35 : 1;
    if (element.kind === 'text') {
      if (element.id === writing) continue;
      context.font = fontOf(element);
      context.textAlign = 'left';
      element.text.split('\n').forEach((line, i) => {
        context.fillText(line, element.x, element.y + i * element.size * LINE_HEIGHT);
      });
      continue;
    }
    context.lineWidth = element.width;
    if (element.kind === 'shape') {
      drawShape(context, element, element.id !== writing);
      continue;
    }
    const { points, width } = element;
    const [first] = points;
    if (!first) continue;
    context.beginPath();
    if (points.length === 1) {
      context.arc(first[0], first[1], width / 2, 0, Math.PI * 2);
      context.fill();
      continue;
    }
    context.moveTo(first[0], first[1]);
    // Des courbes passant par les milieux lissent l'écriture.
    for (let i = 1; i < points.length - 1; i++) {
      const [x, y] = points[i]!;
      const [nx, ny] = points[i + 1]!;
      context.quadraticCurveTo(x, y, (x + nx) / 2, (y + ny) / 2);
    }
    context.lineTo(...points.at(-1)!);
    context.stroke();
  }
  context.globalAlpha = 1;
  context.globalCompositeOperation = 'source-over';
}

/** Pas des motifs de fond, en dimensions logiques. */
export const BACKGROUND_STEPS: Record<BoardBackground, number> = {
  dots: 30,
  grid: 30,
  lines: 45,
  plain: 0,
};
export const BACKGROUND_INK = '#d5d9e4';

/** Le motif de fond d'une image téléchargée. */
function drawBackground(
  context: CanvasRenderingContext2D,
  background: BoardBackground,
  { left, top, width, height }: ReturnType<typeof imageBounds>,
) {
  const step = BACKGROUND_STEPS[background];
  if (!step) return;
  context.fillStyle = BACKGROUND_INK;
  const first = (from: number) => Math.ceil(from / step) * step;
  if (background === 'dots') {
    for (let x = first(left); x <= left + width; x += step) {
      for (let y = first(top); y <= top + height; y += step) context.fillRect(x - 1, y - 1, 2, 2);
    }
    return;
  }
  for (let y = first(top); y <= top + height; y += step) context.fillRect(left, y, width, 1);
  if (background === 'lines') return;
  for (let x = first(left); x <= left + width; x += step) context.fillRect(x, top, 1, height);
}

/** Marge autour du dessin, dans l'image téléchargée. */
const BORDER = 20;

/** La zone de l'image : la partie centrale, étendue à tout ce qui est écrit autour. */
export function imageBounds(elements: BoardElement[]) {
  let [left, top, right, bottom] = [0, 0, BOARD_WIDTH, BOARD_HEIGHT];
  for (const element of elements.filter(visible)) {
    const bounds = boundsOf(element);
    left = Math.min(left, bounds.left - BORDER);
    top = Math.min(top, bounds.top - BORDER);
    right = Math.max(right, bounds.right + BORDER);
    bottom = Math.max(bottom, bounds.bottom + BORDER);
  }
  return { left, top, width: right - left, height: bottom - top };
}

/** Image d'une page sur son fond blanc, à conserver. */
export function boardImage(elements: BoardElement[], background: BoardBackground = 'dots'): string {
  const bounds = imageBounds(elements);
  // Deux points par unité, sans dépasser ce qu'un navigateur sait dessiner.
  const sharpness = Math.min(2, 4096 / Math.max(bounds.width, bounds.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bounds.width * sharpness);
  canvas.height = Math.round(bounds.height * sharpness);
  const ink = document.createElement('canvas');
  ink.width = canvas.width;
  ink.height = canvas.height;
  const pen = ink.getContext('2d')!;
  pen.scale(sharpness, sharpness);
  pen.translate(-bounds.left, -bounds.top);
  drawBoard(pen, elements);
  const context = canvas.getContext('2d')!;
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.save();
  context.scale(sharpness, sharpness);
  context.translate(-bounds.left, -bounds.top);
  drawBackground(context, background, bounds);
  context.restore();
  context.drawImage(ink, 0, 0);
  return canvas.toDataURL('image/png');
}

// ---------- fichiers ----------
export const MAX_FILE_BYTES = 8 * 1024 * 1024;

export function toFile({ name, background, elements }: BoardPage): BoardFile {
  return {
    format: 'formeo-ardoise',
    version: 1,
    name,
    background,
    elements: elements.map(({ from: _, ...element }) => element),
  };
}

/** Un fichier enregistré depuis l'ardoise ; tout autre est refusé. */
export function parseFile(content: string): BoardFile {
  const invalid = new Error('Ce fichier n’est pas une ardoise Formeo.');
  let data: unknown;
  try {
    data = JSON.parse(content);
  } catch {
    throw invalid;
  }
  const file = boardFileSchema.safeParse(data);
  if (!file.success) throw invalid;
  return file.data;
}

/** Nom de fichier sans accents ni signes. */
export const fileName = (name: string) =>
  name
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'ardoise';

/** Taille visée d'un envoi, en caractères : l'API en limite le volume. */
const PACKET = 150_000;

/** Pose des éléments en autant d'envois qu'il faut. */
export function putOps(pageId: string, elements: BoardElement[]): BoardOp[] {
  const ops: Extract<BoardOp, { type: 'put' }>[] = [];
  let size = 0;
  for (const { ...element } of elements) {
    // L'auteur est attribué par l'ardoise elle-même.
    delete (element as { from?: number }).from;
    const length = JSON.stringify(element).length;
    const last = ops.at(-1);
    if (last && last.elements.length < MAX_ELEMENTS_PER_SEND && size + length <= PACKET) {
      last.elements.push(element);
      size += length;
    } else {
      ops.push({ type: 'put', pageId, elements: [element] });
      size = length;
    }
  }
  return ops;
}

/** Les opérations qui annulent « op », d'après la page avant elle. */
export function undoOf(page: BoardPage, op: BoardOp): BoardOp[] {
  if (op.type === 'put') {
    const changed = new Set(op.elements.map((element) => element.id));
    const before = page.elements.filter((element) => changed.has(element.id));
    const kept = new Set(before.map((element) => element.id));
    const added = [...changed].filter((id) => !kept.has(id));
    return [
      ...(added.length ? [{ type: 'delete' as const, pageId: page.id, ids: added }] : []),
      ...putOps(page.id, before),
    ];
  }
  if (op.type === 'delete') {
    return putOps(
      page.id,
      page.elements.filter((element) => op.ids.includes(element.id)),
    );
  }
  return [];
}
