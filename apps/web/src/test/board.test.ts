import {
  applyBoardOp,
  emptyBoard,
  type BoardElement,
  type BoardOp,
  type BoardPage,
  type BoardState,
} from '@formeo/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createShape,
  fileName,
  fitView,
  hitTest,
  imageBounds,
  parseFile,
  putOps,
  toBoard,
  toFile,
  translate,
  undoOf,
  wrap,
} from '../lib/board';
import { readBoard } from '../lib/local-board';

// Sans moyen de mesurer, la largeur d'un texte est estimée.
vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
afterEach(() => localStorage.clear());

const style = { id: 's', color: '#111827' as const, width: 4 };
const stroke = (id: string, points: [number, number][], erase = false): BoardElement => ({
  kind: 'stroke',
  id,
  color: '#111827',
  width: 6,
  erase,
  points,
});

describe('vue et placement', () => {
  it('place les points sur la feuille, jusqu’à une limite lointaine', () => {
    const view = { scale: 0.5, x: 30, y: 0 };
    expect(toBoard(280, 290, { left: 100, top: 50 }, view)).toEqual([300, 480]);
    expect(toBoard(0, 99_999, { left: 100, top: 50 }, view)).toEqual([-260, 3600]);
  });

  it('remplit l’écran, et ne recule que pour montrer ce qui en sort', () => {
    // Écran large : la zone centrale (600 × 600) est au milieu, de la place sur les côtés.
    const wide = fitView([], 900, 600);
    expect(wide).toEqual({ scale: 1, x: 150, y: 0 });
    // Un trait déjà visible ne déplace rien ; un trait au-delà fait reculer la vue.
    expect(fitView([stroke('a', [[-140, 300]])], 900, 600)).toEqual(wide);
    expect(fitView([], 300, 600)).toEqual({ scale: 0.5, x: 0, y: 150 });
    const far = [stroke('a', [[-300, 300]])];
    expect(fitView(far, 300, 600)).toEqual({ scale: 0.25, x: 75, y: 225 });
    // La gomme ne fait pas reculer ; l'image téléchargée contient tout le dessin.
    expect(fitView([stroke('e', [[-900, 0]], true)], 900, 600)).toEqual(wide);
    expect(imageBounds([stroke('a', [[-100, 300]])])).toEqual({
      left: -123,
      top: 0,
      width: 723,
      height: 600,
    });
  });
});

describe('vue entre les barres d’outils', () => {
  const insets = { top: 56, bottom: 52 };

  it('place la zone centrale entre les barres, sans bouger quand on écrit sous elles', () => {
    const start = fitView([], 900, 708, insets);
    expect(start).toEqual({ scale: 1, x: 150, y: 56 });
    // Tout en haut et tout en bas de l'écran : la page ne saute pas sous la main.
    expect(
      fitView([stroke('a', [[300, -50]]), stroke('b', [[300, 645]])], 900, 708, insets),
    ).toEqual(start);
    expect(fitView([stroke('c', [[300, -300]])], 900, 708, insets).scale).toBeLessThan(1);
  });
});

describe('toucher un élément', () => {
  const frame = createShape('rectangle', [0, 0], [400, 400], { ...style, id: 'cadre' });
  const circle = createShape('circle', [100, 100], [200, 200], { ...style, id: 'rond' });
  const line = createShape('line', [0, 500], [400, 500], { ...style, id: 'ligne' });
  const elements = [
    circle,
    line,
    frame,
    stroke('trait', [[300, 300]]),
    stroke('g', [[0, 0]], true),
  ];

  it('préfère le tracé, puis la forme qui contient le point', () => {
    const at = (x: number, y: number) => hitTest(elements, [x, y], 5)?.id;
    expect(at(150, 101)).toBe('rond');
    // À l'intérieur du rond, le cadre posé après lui est au-dessus.
    expect(at(150, 150)).toBe('cadre');
    expect(at(302, 301)).toBe('trait');
    expect(at(200, 503)).toBe('ligne');
    expect(at(200, 540)).toBeUndefined();
    // La gomme manuelle ne se saisit pas : le cadre répond à sa place.
    expect(at(0, 0)).toBe('cadre');
  });

  it('déplace tous les points d’un trait', () => {
    expect(translate(stroke('a', [[1, 2]]), 10, 20)).toMatchObject({ points: [[11, 22]] });
  });
});

describe('annulation et fichiers', () => {
  const page = (elements: BoardElement[]): BoardPage => ({
    id: 'page-1',
    name: 'Ardoise 1',
    elements: elements.map((e) => ({ ...e, from: 1 })),
  });

  it('défait chaque opération à partir de la page d’avant', () => {
    const before = page([stroke('a', [[1, 1]]), stroke('b', [[2, 2]])]);
    const board = { ...emptyBoard(), pages: [before] };
    const apply = (state: BoardState, op: BoardOp) => applyBoardOp(state, op, 1) as BoardState;
    const changes: BoardOp[] = [
      { type: 'delete', pageId: 'page-1', ids: ['a'] },
      { type: 'delete', pageId: 'page-1', ids: ['a', 'b'] },
      {
        type: 'put',
        pageId: 'page-1',
        elements: [stroke('a', [[9, 9]]), stroke('c', [[3, 3]])] as BoardElement[],
      },
    ];
    for (const op of changes) {
      const after = apply(board, op);
      const restored = undoOf(before, op).reduce(apply, after);
      const sorted = [...restored.pages[0]!.elements].sort((x, y) => x.id.localeCompare(y.id));
      expect(sorted).toEqual(before.elements);
    }
  });

  it('découpe un long contenu en envois acceptés', () => {
    const many = Array.from({ length: 250 }, (_, i) => stroke(`s${i}`, [[1, 1]]));
    expect(putOps('p', many).map((op) => op.type === 'put' && op.elements.length)).toEqual([
      100, 100, 50,
    ]);
    const heavy = Array.from({ length: 4 }, (_, i) =>
      stroke(
        `h${i}`,
        Array.from({ length: 4000 }, () => [123.4, 567.8] as [number, number]),
      ),
    );
    for (const op of putOps('p', heavy)) expect(JSON.stringify(op).length).toBeLessThan(300_000);
  });

  it('relit ce qu’il a écrit, et nomme les fichiers sans accents', () => {
    const file = toFile(page([stroke('a', [[1, 1]])]));
    expect(parseFile(JSON.stringify(file))).toEqual(file);
    expect(() => parseFile('pas du JSON')).toThrow(/n’est pas une ardoise/);
    expect(fileName('Boucle « tant que » (été)')).toBe('boucle-tant-que-ete');
    expect(fileName('???')).toBe('ardoise');
    expect(wrap('un deux trois', 60, 20)).toEqual(['un', 'deux', 'trois']);
  });

  it('reprend l’ardoise gardée sur l’appareil, sans se fier à un contenu abîmé', () => {
    const saved = { active: 'page-1', pages: [page([stroke('a', [[1, 1]])])] };
    localStorage.setItem('formeo-ardoise-7', JSON.stringify(saved));
    expect(readBoard(7).pages[0]!.elements).toHaveLength(1);
    expect(readBoard(8)).toEqual(emptyBoard());
    localStorage.setItem('formeo-ardoise-7', '{"pages":[{"elements":[{"kind":"x"}]}]}');
    expect(readBoard(7)).toEqual(emptyBoard());
  });
});
