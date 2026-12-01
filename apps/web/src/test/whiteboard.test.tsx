import {
  applyBoardOp,
  emptyBoard,
  type BoardElement,
  type BoardOp,
  type BoardState,
} from '@formeo/shared';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ConfirmProvider } from '../components/ConfirmDialog';
import { Avatar } from '../components/ui';
import { Whiteboard } from '../components/Whiteboard';
import { centerSquare } from '../lib/avatar';

beforeAll(() => {
  // jsdom n'ouvre pas les fenêtres modales.
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
});
// La place laissée à la feuille : 360 × 480 points.
beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(private readonly measure: () => void) {}
      observe() {
        this.measure();
      }
      disconnect() {}
    },
  );
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(360);
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(480);
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
    left: 0,
    top: 0,
    width: 360,
    height: 480,
  } as DOMRect);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** L'ardoise comme la tient son parent : chaque opération s'applique et se retient. */
function show({ start = emptyBoard(), disabled = false } = {}) {
  const sent: BoardOp[] = [];
  let latest = start;
  /** Une opération venue d'une autre personne de la salle. */
  let receive = (_op: BoardOp) => {};
  function Parent() {
    const [board, setBoard] = useState(start);
    const run = (op: BoardOp, author: number) => {
      const next = applyBoardOp(latest, op, author);
      if (typeof next === 'string') throw new Error(next);
      latest = next;
      setBoard(next);
    };
    receive = (op) => run(op, 9);
    return (
      <Whiteboard
        board={board}
        self={5}
        disabled={disabled}
        note="Partagée"
        onClose={disabled ? undefined : () => {}}
        onOp={(op) => {
          sent.push(op);
          run(op, 5);
        }}
      />
    );
  }
  render(
    <MemoryRouter>
      <ConfirmProvider>
        <Parent />
      </ConfirmProvider>
    </MemoryRouter>,
  );
  const page = () => latest.pages.find((p) => p.id === latest.active)!;
  return {
    sent,
    board: () => latest,
    elements: () => page().elements,
    page,
    receive: (op: BoardOp) => act(() => void receive(op)),
  };
}

const sheet = () => screen.getByRole('img', { name: /Tableau à main levée/ });
/** La zone centrale (600 × 600) est affichée à l'échelle 0,6, sous la barre d'outils. */
const at = (x: number, y: number) => [x * 0.6, y * 0.6 + 62] as const;
function pointer(
  type: string,
  [x, y]: readonly [number, number],
  { id = 1, pointerType = 'touch', target = sheet() as Element } = {},
) {
  const event = new MouseEvent(type, { bubbles: true, clientX: x, clientY: y, button: 0 });
  Object.assign(event, { pointerId: id, pointerType });
  act(() => void target.dispatchEvent(event));
}
const drag = (from: readonly [number, number], to: readonly [number, number]) => {
  pointer('pointerdown', from);
  pointer('pointermove', to);
  pointer('pointerup', to);
};
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const shapeTool = (label: string) => {
  click('Formes');
  click(label);
};
const box = (id: string, x: number, y: number): BoardElement => ({
  kind: 'shape',
  id,
  shape: 'rectangle',
  x,
  y,
  w: 200,
  h: 100,
  color: '#111827',
  width: 6,
  text: '',
});
const filled = (...elements: BoardElement[]) => {
  const board = emptyBoard();
  board.pages[0]!.elements = elements.map((e) => ({ ...e, from: 9 }));
  return board;
};

describe('écriture à la main', () => {
  it('écrit au doigt, un trait à la fois', () => {
    const t = show();
    pointer('pointerdown', at(10, 10));
    pointer('pointermove', at(60, 10));
    // La paume ou un second doigt, une fois le trait lancé : ignoré.
    pointer('pointerdown', at(100, 100), { id: 2 });
    pointer('pointermove', at(120, 120), { id: 2 });
    pointer('pointermove', at(70, 30));
    pointer('pointerup', at(70, 30));
    pointer('pointermove', at(200, 200));
    expect(t.elements()).toHaveLength(1);
    expect(t.elements()[0]).toMatchObject({
      kind: 'stroke',
      points: [
        [10, 10],
        [60, 10],
        [70, 30],
      ],
    });
  });

  it('ignore la main posée dès qu’un stylet est utilisé', () => {
    const t = show();
    pointer('pointerdown', at(10, 10), { pointerType: 'pen' });
    pointer('pointerup', at(10, 10), { pointerType: 'pen' });
    pointer('pointerdown', at(50, 50), { id: 2, pointerType: 'touch' });
    expect(t.elements()).toHaveLength(1);
  });

  it('choisit la couleur, et annule geste par geste', () => {
    const t = show();
    click('Couleur et épaisseur');
    click('Rouge');
    drag(at(10, 10), at(50, 50));
    drag(at(60, 60), at(90, 90));
    expect(t.elements().map((e) => e.color)).toEqual(['#dc2626', '#dc2626']);
    click('Annuler');
    expect(t.elements()).toHaveLength(1);
    fireEvent.keyDown(sheet(), { key: 'z', ctrlKey: true });
    expect(t.elements()).toHaveLength(0);
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Annuler' }).disabled).toBe(true);
  });
});

describe('les deux gommes', () => {
  it('manuelle : un trait large qui efface ce qui est dessous', () => {
    const t = show({ start: filled(box('a', 100, 100)) });
    click('Gomme manuelle (en frottant)');
    drag(at(100, 100), at(150, 100));
    expect(t.elements()).toHaveLength(2);
    expect(t.elements()[1]).toMatchObject({ kind: 'stroke', erase: true, width: 30 });
  });

  it('de forme entière : retire chaque élément touché, et le rend à l’annulation', () => {
    const t = show({ start: filled(box('a', 0, 0), box('b', 300, 300), box('c', 0, 400)) });
    click('Gomme de forme entière');
    // Le doigt part du bord de « a » et passe par l'intérieur de « b ».
    pointer('pointerdown', at(100, 0));
    pointer('pointermove', at(400, 350));
    pointer('pointerup', at(400, 350));
    expect(t.elements().map((e) => e.id)).toEqual(['c']);
    click('Annuler');
    expect(t.elements().map((e) => e.id)).toEqual(['c', 'a', 'b']);
  });
});

describe('formes', () => {
  it('trace la forme choisie, la sélectionne et permet d’y écrire', () => {
    const t = show();
    shapeTool('Losange (décision)');
    drag(at(100, 100), at(300, 220));
    expect(t.elements()[0]).toMatchObject({ shape: 'diamond', x: 100, y: 100, w: 200, h: 120 });
    expect(
      screen.getByRole('button', { name: 'Choisir et déplacer' }).getAttribute('aria-pressed'),
    ).toBe('true');
    click('Écrire');
    const field = screen.getByRole('textbox', { name: 'Texte de la forme' });
    expect(document.activeElement).toBe(field);
    fireEvent.change(field, { target: { value: 'x > 0 ?' } });
    fireEvent.keyDown(field, { key: 'Escape' });
    expect(t.elements()[0]).toMatchObject({ text: 'x > 0 ?' });
    click('Annuler');
    expect(t.elements()[0]).toMatchObject({ text: '' });
    click('Annuler');
    expect(t.elements()).toEqual([]);
  });

  it('pose une taille habituelle d’un simple appui ; carré et rond restent réguliers', () => {
    const t = show();
    shapeTool('Carré');
    pointer('pointerdown', at(300, 300));
    pointer('pointerup', at(300, 300));
    expect(t.elements()[0]).toMatchObject({ x: 245, y: 245, w: 110, h: 110 });
    shapeTool('Rond');
    drag(at(100, 100), at(180, 130));
    expect(t.elements()[1]).toMatchObject({ shape: 'circle', w: 80, h: 80 });
    shapeTool('Flèche');
    drag(at(400, 400), at(300, 380));
    expect(t.elements()[2]).toMatchObject({ shape: 'arrow', x: 400, y: 400, w: -100, h: -20 });
  });

  it('déplace, redimensionne, duplique, recolore et supprime la forme choisie', () => {
    const t = show({ start: filled(box('a', 100, 100)) });
    click('Choisir et déplacer');
    drag(at(150, 150), at(170, 190));
    expect(t.elements()[0]).toMatchObject({ x: 120, y: 140 });
    // La poignée du coin change la taille.
    const handle = screen.getByRole('button', { name: 'Redimensionner' });
    pointer('pointerdown', at(320, 240), { target: handle });
    pointer('pointermove', at(420, 340));
    pointer('pointerup', at(420, 340));
    expect(t.elements()[0]).toMatchObject({ w: 300, h: 200 });
    fireEvent.keyDown(sheet(), { key: 'ArrowRight' });
    expect(t.elements()[0]).toMatchObject({ x: 124 });
    click('Bleu');
    expect(t.elements()[0]).toMatchObject({ color: '#1d4ed8' });
    click('Remplir la forme');
    click('Trait épais');
    expect(t.elements()[0]).toMatchObject({ fill: true, width: 12 });
    click('Dupliquer');
    expect(t.elements()).toHaveLength(2);
    expect(t.elements()[1]).toMatchObject({ x: 148, y: 164, color: '#1d4ed8' });
    fireEvent.keyDown(sheet(), { key: 'Delete' });
    expect(t.elements()).toHaveLength(1);
  });
});

describe('écriture au clavier', () => {
  it('pose un texte à l’endroit touché, puis le corrige ou le retire', () => {
    const t = show();
    click('Écrire au clavier');
    pointer('pointerdown', at(100, 200));
    pointer('pointerup', at(100, 200));
    const field = screen.getByRole('textbox', { name: 'Texte à écrire' });
    expect(field.style.fontFamily).toContain('Caveat');
    fireEvent.change(field, { target: { value: 'Algorithme de tri' } });
    // Toucher ailleurs pose le texte.
    pointer('pointerdown', at(400, 400));
    pointer('pointerup', at(400, 400));
    expect(screen.queryByRole('textbox', { name: 'Texte à écrire' })).toBeNull();
    expect(t.elements()).toEqual([
      expect.objectContaining({ kind: 'text', text: 'Algorithme de tri', x: 100, size: 36 }),
    ]);
    // Un texte vidé disparaît.
    pointer('pointerdown', at(105, 200));
    pointer('pointerup', at(105, 200));
    const again = screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Texte à écrire' });
    expect(again.value).toBe('Algorithme de tri');
    fireEvent.change(again, { target: { value: '  ' } });
    fireEvent.blur(again);
    expect(t.elements()).toEqual([]);
  });
});

const label = (name: string) => screen.getByRole('button', { name });
const word = (id: string, x: number, y: number): BoardElement => ({
  kind: 'text',
  id,
  x,
  y,
  text: 'Boucle',
  color: '#111827',
  size: 40,
});

describe('texte déplaçable et mis en forme', () => {
  it('se déplace avec l’outil texte ; un simple appui le corrige', () => {
    const t = show({ start: filled(word('t', 100, 100)) });
    click('Écrire au clavier');
    drag(at(120, 120), at(220, 320));
    expect(t.elements()[0]).toMatchObject({ x: 200, y: 300, text: 'Boucle' });
    expect(screen.queryByRole('textbox')).toBeNull();
    pointer('pointerdown', at(210, 320));
    pointer('pointerup', at(210, 320));
    expect(screen.getByRole<HTMLTextAreaElement>('textbox').value).toBe('Boucle');
  });

  it('change de taille, de couleur et d’écriture pendant la saisie, sans la quitter', () => {
    const t = show();
    click('Écrire au clavier');
    pointer('pointerdown', at(100, 200));
    pointer('pointerup', at(100, 200));
    const field = screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Texte à écrire' });
    fireEvent.change(field, { target: { value: 'Tri' } });
    // La barre ne prend pas le curseur au champ.
    expect(fireEvent.pointerDown(label('Texte plus grand'))).toBe(false);
    click('Texte plus grand');
    click('Texte plus grand');
    click('Rouge');
    click('Gras');
    fireEvent.click(screen.getByTitle('Changer d’écriture'));
    expect(screen.getByRole('status', { name: 'Taille du texte' }).textContent).toBe('52');
    expect([field.style.color, field.style.fontWeight]).toEqual(['rgb(220, 38, 38)', '700']);
    expect(field.style.fontFamily).toContain('Source Sans');
    click('Valider le texte');
    expect(t.elements()[0]).toMatchObject({
      text: 'Tri',
      size: 52,
      color: '#dc2626',
      bold: true,
      font: 'sans',
    });
    // Posé, il reste choisi : les mêmes réglages s'appliquent encore.
    click('Texte plus petit');
    expect(t.elements()[0]).toMatchObject({ size: 44 });
  });

  it('se déplace par sa poignée pendant la saisie', () => {
    const t = show({ start: filled(word('t', 100, 100)) });
    click('Écrire au clavier');
    pointer('pointerdown', at(110, 110));
    pointer('pointerup', at(110, 110));
    const grip = label('Déplacer le texte');
    pointer('pointerdown', [0, 0], { target: grip });
    pointer('pointermove', [60, 30], { target: grip });
    pointer('pointerup', [60, 30], { target: grip });
    click('Valider le texte');
    expect(t.elements()[0]).toMatchObject({ x: 200, y: 150 });
  });

  it('grandit en tirant son coin', () => {
    const t = show({ start: filled(word('t', 100, 100)) });
    click('Choisir et déplacer');
    pointer('pointerdown', at(110, 110));
    pointer('pointerup', at(110, 110));
    const corner = label('Changer la taille du texte');
    // Largeur estimée : 6 lettres × 40 × 0,45 = 108 ; hauteur 46.
    pointer('pointerdown', at(208, 146), { target: corner });
    pointer('pointermove', at(316, 192));
    pointer('pointerup', at(316, 192));
    expect(t.elements()[0]).toMatchObject({ size: 80, x: 100, y: 100 });
  });
});

describe('défilement et zoom', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());
  const shownZoom = () => screen.getByRole('status', { name: 'Zoom' }).textContent;
  const settle = () => act(() => void vi.advanceTimersByTime(150));
  const views = (sent: BoardOp[]) => sent.flatMap((op) => (op.type === 'view' ? [op.rect] : []));

  it('zoome, revient à la vue d’ensemble et le fait suivre', () => {
    const t = show();
    expect(shownZoom()).toBe('60 %');
    click('Zoomer');
    expect(shownZoom()).toBe('75 %');
    settle();
    expect(views(t.sent)).toHaveLength(1);
    expect(views(t.sent)[0]!.w).toBeCloseTo(480);
    expect(shownZoom()).toBe('75 %');
    click('Voir tout');
    expect(shownZoom()).toBe('60 %');
    expect(views(t.sent).at(-1)).toEqual({ x: 0, y: 0, w: 600, h: 600 });
  });

  it('cadre tout ce qui est écrit, même loin d’un seul côté', () => {
    const t = show({ start: filled(box('a', 1000, 100)) });
    click('Voir tout');
    // De 0 à 1223 en largeur : la zone centrale et la forme, sans vide inutile à gauche.
    expect(views(t.sent).at(-1)).toEqual({ x: 0, y: 0, w: 1223, h: 600 });
    expect(shownZoom()).toBe('29 %');
  });

  it('défile à la molette et à la main, avec une barre quand le dessin dépasse', () => {
    const t = show();
    expect(screen.queryByRole('scrollbar')).toBeNull();
    fireEvent.wheel(sheet(), { deltaY: 300 });
    settle();
    // 300 points d'écran, soit 500 sur la feuille.
    const first = views(t.sent).at(-1)!;
    fireEvent.wheel(sheet(), { deltaY: 300, shiftKey: true });
    settle();
    expect(views(t.sent).at(-1)!.x - first.x).toBeCloseTo(500);
    expect(screen.getByRole('scrollbar', { name: 'Défilement vertical' })).toBeTruthy();
    expect(screen.getByRole('scrollbar', { name: 'Défilement horizontal' })).toBeTruthy();
    click('Faire défiler la feuille');
    drag([200, 200], [200, 140]);
    settle();
    expect(views(t.sent).at(-1)!.y - first.y).toBeCloseTo(100);
    // Faire défiler n'écrit rien.
    expect(t.elements()).toEqual([]);
  });

  it('suit la personne qui fait défiler, pas ses propres envois', () => {
    const t = show();
    t.receive({ type: 'view', pageId: 'page-1', rect: { x: 0, y: 0, w: 180, h: 186 } });
    expect(shownZoom()).toBe('200 %');
    // Je regarde ailleurs, puis l'autre bouge : je le rejoins.
    click('Dézoomer');
    expect(shownZoom()).toBe('160 %');
    t.receive({ type: 'view', pageId: 'page-1', rect: { x: 0, y: 0, w: 360, h: 372 } });
    expect(shownZoom()).toBe('100 %');
  });

  it('se laisse regarder sans la main, sans déplacer les autres', () => {
    const t = show({ disabled: true });
    drag([200, 300], [200, 100]);
    click('Zoomer');
    settle();
    expect(shownZoom()).toBe('75 %');
    expect(t.sent).toEqual([]);
    click('Voir tout');
    expect(shownZoom()).toBe('60 %');
  });

  it('zoome à deux doigts sans laisser de trait', () => {
    const t = show();
    pointer('pointerdown', [150, 200], { id: 1 });
    pointer('pointerdown', [210, 200], { id: 2 });
    pointer('pointermove', [120, 200], { id: 1 });
    pointer('pointermove', [240, 200], { id: 2 });
    pointer('pointerup', [120, 200], { id: 1 });
    pointer('pointerup', [240, 200], { id: 2 });
    settle();
    expect(shownZoom()).toBe('120 %');
    expect(t.elements()).toEqual([]);
  });
});

describe('outils', () => {
  it('surligne, rétablit ce qui a été annulé, et change le fond', () => {
    const t = show();
    click('Surligneur');
    drag(at(10, 10), at(50, 50));
    expect(t.elements()[0]).toMatchObject({ highlight: true, width: 24 });
    click('Annuler');
    expect(t.elements()).toEqual([]);
    click('Rétablir');
    expect(t.elements()).toHaveLength(1);
    fireEvent.keyDown(sheet(), { key: 'z', ctrlKey: true });
    fireEvent.keyDown(sheet(), { key: 'Z', ctrlKey: true, shiftKey: true });
    expect(t.elements()).toHaveLength(1);
    // Un nouveau geste oublie ce qui restait à rétablir.
    click('Annuler');
    drag(at(60, 60), at(90, 90));
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Rétablir' }).disabled).toBe(true);
    click('Fond de la page');
    click('Quadrillage');
    expect(t.page().background).toBe('grid');
  });

  it('se choisit au clavier', () => {
    show();
    for (const [key, name] of [
      ['v', 'Choisir et déplacer'],
      ['h', 'Faire défiler la feuille'],
      ['t', 'Écrire au clavier'],
      ['r', 'Gomme de forme entière'],
    ]) {
      fireEvent.keyDown(sheet(), { key });
      expect(label(name!).getAttribute('aria-pressed')).toBe('true');
    }
  });
});

describe('pages', () => {
  it('efface une page après accord, et la rend à l’annulation', async () => {
    const t = show({ start: filled(box('a', 0, 0), box('b', 300, 300)) });
    click('Fichier');
    await act(async () => void click('Effacer la page'));
    await act(async () => void click('Effacer'));
    expect(t.elements()).toEqual([]);
    click('Annuler');
    expect(t.elements().map((e) => e.id)).toEqual(['a', 'b']);
  });

  it('ouvre une page par onglet, la renomme et la supprime après accord', async () => {
    const t = show();
    click('Nouvelle page');
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
      'Ardoise 1',
      'Ardoise 2',
    ]);
    expect(t.page().name).toBe('Ardoise 2');
    click('Renommer Ardoise 2');
    const name = screen.getByRole('textbox', { name: 'Nom de la page' });
    fireEvent.change(name, { target: { value: '  Boucle for  ' } });
    fireEvent.submit(name.closest('form')!);
    expect(t.page().name).toBe('Boucle for');
    drag(at(10, 10), at(50, 50));
    click('Supprimer Boucle for');
    await act(async () => void click('Supprimer'));
    expect(t.board().pages.map((p) => p.name)).toEqual(['Ardoise 1']);
    // La dernière page ne se supprime pas.
    expect(screen.queryByRole('button', { name: 'Supprimer Ardoise 1' })).toBeNull();
    fireEvent.click(screen.getByRole('tab', { name: 'Ardoise 1' }));
  });

  it('enregistre la page dans un fichier, puis l’importe dans un nouvel onglet', async () => {
    const t = show({ start: filled(box('a', 10, 10)) });
    let saved: Blob | undefined;
    URL.createObjectURL = vi.fn((blob: Blob) => ((saved = blob), 'blob:ardoise'));
    URL.revokeObjectURL = vi.fn();
    const links: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      links.push(this.download);
    });
    click('Fichier');
    click('Enregistrer la page (fichier)');
    expect(links).toEqual(['ardoise-1.ardoise.json']);
    const content = await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.readAsText(saved!);
    });
    expect(JSON.parse(content)).toMatchObject({ format: 'formeo-ardoise', name: 'Ardoise 1' });
    expect(content).not.toContain('"from"');

    const input = screen.getByLabelText('Fichier d’ardoise à importer');
    const pick = (text: string) =>
      act(async () => {
        const file = new File([text], 'x.json');
        file.text = () => Promise.resolve(text);
        fireEvent.change(input, { target: { files: [file] } });
      });
    await pick(content);
    expect(t.board().pages.map((p) => p.name)).toEqual(['Ardoise 1', 'Ardoise 1 (2)']);
    expect(t.elements()[0]).toMatchObject({ shape: 'rectangle', x: 10 });
    expect(t.elements()[0]!.id).not.toBe('a');
    await pick('{"format":"autre"}');
    expect(screen.getByRole('alert').textContent).toMatch(/n’est pas une ardoise/);
    expect(t.board().pages).toHaveLength(2);
  });
});

describe('sans la main', () => {
  it('se regarde seulement', () => {
    const start: BoardState = filled(box('a', 100, 100));
    const t = show({ start, disabled: true });
    pointer('pointerdown', at(10, 10));
    expect(t.sent).toEqual([]);
    for (const name of ['Stylo', 'Formes', 'Gomme de forme entière', 'Nouvelle page']) {
      expect(screen.getByRole<HTMLButtonElement>('button', { name }).disabled).toBe(true);
    }
    expect(screen.queryByRole('button', { name: 'Fermer l’ardoise' })).toBeNull();
    // Télécharger reste possible, pas importer.
    click('Fichier');
    expect(
      screen.getByRole<HTMLButtonElement>('button', { name: 'Importer un fichier' }).disabled,
    ).toBe(true);
    expect(
      screen.getByRole<HTMLButtonElement>('button', { name: 'Télécharger l’image (PNG)' }).disabled,
    ).toBe(false);
  });

  it('occupe sa place par défaut, même sur téléphone ; le plein écran se demande', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    show();
    const area = screen.getByRole('region', { name: 'Ardoise' });
    expect(area.className).toContain('size-full');
    expect(area.className).not.toContain('fixed');
    expect([sheet().getAttribute('width'), sheet().getAttribute('height')]).toEqual(['360', '480']);
    click('Tableau en plein écran');
    expect(area.className).toContain('fixed');
  });
});

describe('photo de profil', () => {
  it('recadre au centre', () => {
    expect(centerSquare(800, 600)).toEqual({ x: 100, y: 0, side: 600 });
    expect(centerSquare(300, 500)).toEqual({ x: 0, y: 100, side: 300 });
  });

  it('montre la photo, et les initiales si elle manque ou échoue', () => {
    const { container } = render(<Avatar name="Fanja Andrianjafy" src="/api/avatars/x" />);
    const image = container.querySelector('img')!;
    expect(image.getAttribute('src')).toBe('/api/avatars/x');
    fireEvent.error(image);
    expect(container.textContent).toBe('FA');
  });
});
