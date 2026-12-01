import {
  applyBoardOp,
  boardFileSchema,
  emptyBoard,
  isBlankBoard,
  MAX_BOARD_PAGES,
  MAX_STROKE_POINTS,
  type BoardElement,
  type BoardOp,
  type BoardState,
} from '@formeo/shared';
import { describe, expect, it } from 'vitest';

const stroke = (id: string, count = 1): BoardOp => ({
  type: 'stroke',
  pageId: 'page-1',
  stroke: {
    id,
    color: '#111827',
    width: 3,
    erase: false,
    points: Array.from({ length: count }, () => [1, 1] as [number, number]),
  },
});
const text = (id: string, value = 'Bonjour'): BoardElement => ({
  kind: 'text',
  id,
  x: 0,
  y: 0,
  text: value,
  color: '#111827',
  size: 34,
});
/** Applique les opérations ; échoue au premier refus. */
function after(board: BoardState, ...ops: BoardOp[]) {
  return ops.reduce((current, op) => {
    const next = applyBoardOp(current, op, 1);
    if (typeof next === 'string') throw new Error(next);
    return next;
  }, board);
}
const ids = (board: BoardState, page = 0) => board.pages[page]!.elements.map((e) => e.id);

describe('règles de l’ardoise', () => {
  it('ne modifie pas l’ardoise reçue, et sait reconnaître une ardoise vierge', () => {
    const start = emptyBoard();
    const next = after(start, stroke('a'));
    expect(ids(start)).toEqual([]);
    expect(isBlankBoard(start)).toBe(true);
    expect(isBlankBoard(next)).toBe(false);
  });

  it('remplace un élément en le passant au-dessus, sans changer son auteur', () => {
    const board = after(emptyBoard(), {
      type: 'put',
      pageId: 'page-1',
      elements: [text('t'), text('u')],
    });
    const moved = applyBoardOp(
      board,
      { type: 'put', pageId: 'page-1', elements: [text('t', 'Salut')] },
      2,
    ) as BoardState;
    expect(ids(moved)).toEqual(['u', 't']);
    expect(moved.pages[0]!.elements[1]).toMatchObject({ text: 'Salut', from: 1 });
    // Reposé à l'identique, il ne bouge pas.
    const again = after(board, { type: 'put', pageId: 'page-1', elements: [text('t')] });
    expect(ids(again)).toEqual(['t', 'u']);
  });

  it('protège le trait d’un autre et limite sa longueur', () => {
    const board = after(emptyBoard(), stroke('a'));
    expect(applyBoardOp(board, stroke('a'), 2)).toBe('foreign');
    expect(applyBoardOp(board, stroke('a', MAX_STROKE_POINTS), 1)).toBe('full');
  });

  it('gère les pages : ajout limité, voisine affichée après suppression, dernière gardée', () => {
    let board = emptyBoard();
    for (let i = 2; i <= MAX_BOARD_PAGES; i++) {
      board = after(board, { type: 'page.add', page: { id: `p${i}`, name: `Page ${i}` } });
    }
    const more: BoardOp = { type: 'page.add', page: { id: 'de-trop', name: 'X' } };
    expect(applyBoardOp(board, more, 1)).toBe('full');
    // Rejouer un ajout ne crée pas de doublon.
    expect(after(board, { type: 'page.add', page: { id: 'p2', name: 'Autre' } })).toBe(board);
    board = after(
      board,
      { type: 'page.show', pageId: 'p2' },
      { type: 'page.remove', pageId: 'p2' },
    );
    expect(board.active).toBe('p3');
    const alone = after(emptyBoard());
    expect(applyBoardOp(alone, { type: 'page.remove', pageId: 'page-1' }, 1)).toBe('last');
    expect(applyBoardOp(alone, { type: 'delete', pageId: 'p9', ids: ['a'] }, 1)).toBe('missing');
  });

  it('refuse un fichier qui n’est pas une ardoise', () => {
    const file = { format: 'formeo-ardoise', version: 1, name: 'Tri', elements: [text('t')] };
    expect(boardFileSchema.safeParse(file).success).toBe(true);
    for (const wrong of [
      { ...file, format: 'autre' },
      { ...file, elements: [{ ...text('t'), color: 'url(x)' }] },
      { ...file, elements: [{ ...text('t'), x: 1e9 }] },
    ]) {
      expect(boardFileSchema.safeParse(wrong).success).toBe(false);
    }
  });
});
