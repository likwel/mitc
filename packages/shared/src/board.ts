/**
 * L'ardoise : des pages (un onglet chacune) faites de traits, de formes et de textes. Chaque
 * changement est une opération ; le navigateur et le serveur l'appliquent avec la même règle,
 * si bien que tous les écrans d'une salle arrivent au même résultat.
 */
import { z } from 'zod';
import {
  BOARD_BACKGROUNDS,
  BOARD_COLORS,
  BOARD_HEIGHT,
  BOARD_MARGIN,
  BOARD_WIDTH,
  MAX_BOARD_PAGES,
  MAX_BOARD_POINTS,
  MAX_BOARD_TEXT,
  MAX_ELEMENTS_PER_SEND,
  MAX_PAGE_ELEMENTS,
  MAX_PAGE_NAME,
  MAX_POINTS_PER_SEND,
  MAX_STROKE_POINTS,
  MAX_TEXT_SIZE,
  MIN_TEXT_SIZE,
  SHAPES,
  TEXT_FONTS,
} from './constants.js';

const id = z.string().regex(/^[\w-]{1,40}$/);
/** Un point peut sortir de la zone centrale : la feuille remplit des écrans de toutes formes. */
const axis = (size: number) =>
  z
    .number()
    .min(-BOARD_MARGIN)
    .max(size + BOARD_MARGIN);
const x = axis(BOARD_WIDTH);
const y = axis(BOARD_HEIGHT);
/** Largeur ou hauteur d'une forme ; négative pour une ligne qui revient en arrière. */
const SPAN = Math.max(BOARD_WIDTH, BOARD_HEIGHT) + 2 * BOARD_MARGIN;
const span = z.number().min(-SPAN).max(SPAN);
const color = z.enum(BOARD_COLORS);
const lineWidth = z.number().min(1).max(60);
const points = (max: number) =>
  z
    .array(z.tuple([x, y]))
    .min(1)
    .max(max);

/** Un morceau de trait, transmis pendant qu'on le dessine. */
export const strokeSchema = z.object({
  id,
  color,
  width: lineWidth,
  /** Gomme manuelle : efface ce qui se trouve dessous. */
  erase: z.boolean(),
  /** Surligneur : l'encre laisse voir ce qu'elle recouvre. */
  highlight: z.boolean().optional(),
  points: points(MAX_POINTS_PER_SEND),
});
export type StrokePart = z.output<typeof strokeSchema>;

export const boardElementSchema = z.discriminatedUnion('kind', [
  strokeSchema.extend({ kind: z.literal('stroke'), points: points(MAX_STROKE_POINTS) }),
  z.object({
    kind: z.literal('shape'),
    id,
    shape: z.enum(SHAPES),
    x,
    y,
    w: span,
    h: span,
    color,
    width: lineWidth,
    /** Écrit au milieu de la forme. */
    text: z.string().max(MAX_BOARD_TEXT),
    /** Intérieur teinté de la couleur du trait. */
    fill: z.boolean().optional(),
  }),
  z.object({
    kind: z.literal('text'),
    id,
    x,
    y,
    text: z.string().min(1).max(MAX_BOARD_TEXT),
    color,
    size: z.number().min(MIN_TEXT_SIZE).max(MAX_TEXT_SIZE),
    bold: z.boolean().optional(),
    /** Absente : écriture manuscrite. */
    font: z.enum(TEXT_FONTS).optional(),
  }),
]);
export type BoardElement = z.output<typeof boardElementSchema>;
export type ShapeElement = Extract<BoardElement, { kind: 'shape' }>;
export type TextElement = Extract<BoardElement, { kind: 'text' }>;
export type StrokeElement = Extract<BoardElement, { kind: 'stroke' }>;
/** Un élément posé sur la feuille, avec son auteur. */
export type BoardItem = BoardElement & { from: number };

/** Partie de la feuille regardée, en dimensions logiques. */
export interface BoardRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface BoardPage {
  id: string;
  name: string;
  /** Absent : points. */
  background?: BoardBackground;
  /** Où regarde la dernière personne qui a fait défiler ; absent : tout ce qui est écrit. */
  focus?: BoardRect & { from: number };
  /** Du dessous vers le dessus. */
  elements: BoardItem[];
}

/** L'ardoise d'une salle : montrée ou non, ses pages et celle que l'on regarde. */
export interface BoardState {
  open: boolean;
  active: string;
  pages: BoardPage[];
}

const background = z.enum(BOARD_BACKGROUNDS);
type BoardBackground = z.output<typeof background>;
const extent = z
  .number()
  .min(1)
  .max(SPAN * 4);
/** La vue peut dépasser un peu la zone où l'on écrit. */
const edge = z
  .number()
  .min(-SPAN * 2)
  .max(SPAN * 2);
const rect = z.object({ x: edge, y: edge, w: extent, h: extent });
const pageName = z.string().trim().min(1, 'Donnez un nom.').max(MAX_PAGE_NAME);
const pageId = id;

export const boardOpSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('open'), open: z.boolean() }),
  z.object({ type: z.literal('page.add'), page: z.object({ id, name: pageName }) }),
  z.object({ type: z.literal('page.rename'), pageId, name: pageName }),
  z.object({ type: z.literal('page.remove'), pageId }),
  z.object({ type: z.literal('page.show'), pageId }),
  z.object({ type: z.literal('stroke'), pageId, stroke: strokeSchema }),
  /** Pose des éléments, ou remplace ceux de même identifiant ; ceux qui changent passent au-dessus. */
  z.object({
    type: z.literal('put'),
    pageId,
    elements: z.array(boardElementSchema).min(1).max(MAX_ELEMENTS_PER_SEND),
  }),
  z.object({ type: z.literal('delete'), pageId, ids: z.array(id).min(1).max(MAX_PAGE_ELEMENTS) }),
  z.object({ type: z.literal('page.background'), pageId, background }),
  /** Défilement ou zoom, que les autres écrans suivent ; null : retour à la vue d'ensemble. */
  z.object({ type: z.literal('view'), pageId, rect: rect.nullable() }),
]);
export type BoardOp = z.output<typeof boardOpSchema>;

/** Une page enregistrée dans un fichier, que l'on peut importer à nouveau. */
export const boardFileSchema = z.object({
  format: z.literal('formeo-ardoise'),
  version: z.literal(1),
  name: pageName,
  background: background.optional(),
  elements: z.array(boardElementSchema).max(MAX_PAGE_ELEMENTS),
});
export type BoardFile = z.output<typeof boardFileSchema>;

export const FIRST_PAGE_ID = 'page-1';
export const emptyBoard = (): BoardState => ({
  open: false,
  active: FIRST_PAGE_ID,
  pages: [{ id: FIRST_PAGE_ID, name: 'Ardoise 1', elements: [] }],
});

/** Rien à montrer à qui arrive : une ardoise telle qu'au début. */
export const isBlankBoard = ({ open, pages }: BoardState) =>
  !open &&
  pages.length === 1 &&
  pages[0]!.id === FIRST_PAGE_ID &&
  pages[0]!.name === 'Ardoise 1' &&
  !pages[0]!.background &&
  !pages[0]!.focus &&
  !pages[0]!.elements.length;

export type BoardError = 'full' | 'foreign' | 'missing' | 'last';

export const BOARD_ERRORS: Record<BoardError, string> = {
  full: 'L’ardoise est pleine : effacez des éléments ou une page pour continuer.',
  foreign: 'Ce trait appartient à quelqu’un d’autre.',
  missing: 'Cette page de l’ardoise n’existe plus.',
  last: 'La dernière page ne se supprime pas.',
};

const countPoints = (pages: BoardPage[]) =>
  pages.reduce(
    (total, page) =>
      page.elements.reduce((sum, e) => sum + (e.kind === 'stroke' ? e.points.length : 0), total),
    0,
  );

/** Même contenu, quel que soit l'ordre des champs ; l'auteur ne compte pas. */
function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  const keys = (value: object) => Object.keys(value).filter((key) => key !== 'from');
  const names = keys(a);
  return (
    names.length === keys(b).length &&
    names.every((key) => same(a[key as keyof typeof a], b[key as keyof typeof b]))
  );
}

/** Les nouveaux éléments d'une page, ou le motif du refus. */
function change(
  page: BoardPage,
  op: Extract<BoardOp, { type: 'stroke' | 'put' | 'delete' }>,
  author: number,
): BoardItem[] | BoardError {
  if (op.type === 'delete') {
    const gone = new Set(op.ids);
    return page.elements.filter((element) => !gone.has(element.id));
  }
  if (op.type === 'put') {
    const kept = new Map(page.elements.map((element) => [element.id, element]));
    // Reposé à l'identique (retour du serveur), un élément garde sa place dans la pile.
    const added = new Map(
      op.elements
        .filter((element) => !same(element, kept.get(element.id)))
        .map((element) => [element.id, { ...element, from: kept.get(element.id)?.from ?? author }]),
    );
    const next = [...page.elements.filter((e) => !added.has(e.id)), ...added.values()];
    return next.length > MAX_PAGE_ELEMENTS ? 'full' : next;
  }
  const { stroke } = op;
  const index = page.elements.findIndex((element) => element.id === stroke.id);
  if (index < 0) {
    if (page.elements.length >= MAX_PAGE_ELEMENTS) return 'full';
    return [
      ...page.elements,
      { kind: 'stroke', ...stroke, points: [...stroke.points], from: author },
    ];
  }
  const existing = page.elements[index]!;
  // Nul ne prolonge le trait d'un autre.
  if (existing.kind !== 'stroke' || existing.from !== author) return 'foreign';
  if (existing.points.length + stroke.points.length > MAX_STROKE_POINTS) return 'full';
  const next = [...page.elements];
  next[index] = { ...existing, points: [...existing.points, ...stroke.points] };
  return next;
}

/**
 * Applique une opération ; renvoie la nouvelle ardoise (l'ancienne reste intacte), ou le motif
 * du refus. Rejouer une opération sur les pages ou les éléments est sans effet supplémentaire,
 * sauf pour un trait, que son auteur n'applique qu'une fois.
 */
export function applyBoardOp(
  board: BoardState,
  op: BoardOp,
  author: number,
): BoardState | BoardError {
  if (op.type === 'open') return { ...board, open: op.open };
  if (op.type === 'page.add') {
    if (board.pages.some((page) => page.id === op.page.id)) return board;
    if (board.pages.length >= MAX_BOARD_PAGES) return 'full';
    return { ...board, pages: [...board.pages, { ...op.page, elements: [] }] };
  }
  const index = board.pages.findIndex((page) => page.id === op.pageId);
  const page = board.pages[index];
  if (op.type === 'page.remove') {
    if (!page) return board;
    if (board.pages.length === 1) return 'last';
    const pages = board.pages.filter((p) => p.id !== op.pageId);
    // La page regardée disparaît : sa voisine prend la place.
    const active =
      board.active === op.pageId ? pages[Math.min(index, pages.length - 1)]!.id : board.active;
    return { ...board, active, pages };
  }
  if (!page) return 'missing';
  if (op.type === 'page.show') return { ...board, active: page.id };
  const replace = (next: BoardPage) => ({
    ...board,
    pages: board.pages.map((p) => (p.id === next.id ? next : p)),
  });
  if (op.type === 'page.rename') return replace({ ...page, name: op.name });
  if (op.type === 'page.background') return replace({ ...page, background: op.background });
  if (op.type === 'view') {
    const { focus: _, ...rest } = page;
    return replace(op.rect ? { ...rest, focus: { ...op.rect, from: author } } : rest);
  }
  const elements = change(page, op, author);
  if (typeof elements === 'string') return elements;
  const next = replace({ ...page, elements });
  const adds = op.type === 'stroke' || op.type === 'put';
  return adds && countPoints(next.pages) > MAX_BOARD_POINTS ? 'full' : next;
}
