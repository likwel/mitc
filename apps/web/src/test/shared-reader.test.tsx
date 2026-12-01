import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { END_HEIGHT, SharedReader, SHEET_WIDTH, type Sharing } from '../components/SharedReader';

const scrolls = vi.fn();

/** Un écran de téléphone : 360 × 600 points. */
beforeEach(() => {
  vi.useFakeTimers();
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
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(600);
  HTMLElement.prototype.scrollTo = scrolls;
  scrolls.mockReset();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const lesson = {
  id: 1,
  title: 'Cours',
  type: 'READING' as const,
  durationMinutes: 10,
  content: '## Le cours\n\nTexte',
  videoUrl: null,
  questions: [],
};
const room = (patch: Partial<Sharing> = {}): Sharing => ({
  view: null,
  self: 5,
  control: true,
  frame: null,
  cursors: [],
  onView: vi.fn(),
  onCursor: vi.fn(),
  onFrame: vi.fn(),
  ...patch,
});
const view = (from: number, top = 200, seq = 1) => ({
  lessonId: 1,
  top,
  codeTabs: [],
  from,
  seq,
});
const reader = (sharing: Sharing | null, extra = {}) => (
  <SharedReader lesson={lesson} sharing={sharing} {...extra} />
);
const sheet = () => screen.getByRole('article').parentElement!.style;
const page = () => screen.getByRole('region', { name: 'Page de la leçon' });
const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms));

describe('page partagée de la salle de cours', () => {
  it('garde la même largeur pour tous, et s’ajuste à l’écran hors de la salle', () => {
    const view_ = render(reader(room()));
    expect(sheet().width).toBe(`${SHEET_WIDTH}px`);
    expect(sheet().transform).toBe(`scale(${360 / SHEET_WIDTH})`);
    // Les pages d'exemple intégrées laissent passer le geste en salle.
    expect(screen.getByRole('article').className).toContain('[&_iframe]:pointer-events-none');
    view_.unmount();
    render(reader(null));
    expect(screen.getByRole('article').className).not.toContain('pointer-events-none');
    expect(sheet().width).toBe('360px');
    expect(sheet().transform).toBe('scale(1)');
  });

  it('annonce la hauteur de son écran et montre la zone commune à tous', () => {
    const sharing = room({ frame: 800 });
    render(reader(sharing));
    wait(200);
    // 600 points, moins le bandeau de fin, à l'échelle 0,5.
    expect(sharing.onFrame).toHaveBeenCalledWith((600 - END_HEIGHT) * 2);
    // Un autre écran n'en montre que 800 : la page s'arrête au même endroit.
    expect(page().style.height).toBe('400px');
    expect(screen.getByText(/Fin de la zone partagée/)).toBeTruthy();
  });

  it('garde le bandeau de fin sur le plus petit écran, et avant toute hauteur reçue', () => {
    for (const frame of [null, 5000]) {
      const shown = render(reader(room({ frame })));
      expect(page().style.height).toBe(`${600 - END_HEIGHT}px`);
      expect(screen.getByText(/Fin de la zone partagée/)).toBeTruthy();
      shown.unmount();
    }
    // Hors de la salle, la page prend toute la place.
    render(reader(null));
    expect(page().style.height).toBe('100%');
    expect(screen.queryByText(/Fin de la zone partagée/)).toBeNull();
  });

  it('retrouve la hauteur atteinte, puis retient chaque déplacement', () => {
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(2000);
    const saved = vi.fn();
    const shown = render(reader(null, { resume: { lessonId: 1, ratio: 0.25 }, onPosition: saved }));
    expect(page().scrollTop).toBe(500);
    // Ouvrir la page ne compte pas comme un déplacement.
    fireEvent.scroll(page());
    expect(saved).not.toHaveBeenCalled();
    wait(2000);
    page().scrollTop = 1000;
    fireEvent.scroll(page());
    expect(saved).toHaveBeenLastCalledWith(1, 0.5);
    shown.rerender(
      <SharedReader lesson={{ ...lesson, id: 2 }} sharing={null} onPosition={saved} />,
    );
    expect(saved).toHaveBeenLastCalledWith(2, 0);
  });

  it('montre la page du formateur à une salle qui n’en a pas, à la hauteur reprise', () => {
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(2000);
    const sharing = room({ lead: true });
    render(reader(sharing, { resume: { lessonId: 1, ratio: 0.25 } }));
    wait(500);
    // Échelle 0,5 : 0,25 de 2000 unités.
    expect(sharing.onView).toHaveBeenCalledWith({ top: 500, codeTabs: [] });
  });

  it('suit la page des autres, sans revenir sur la sienne', () => {
    render(reader(room({ view: view(9) })));
    expect(scrolls).toHaveBeenCalledWith(expect.objectContaining({ top: 100 }));
  });

  it('partage son défilement, mais pas celui provoqué par la synchronisation', () => {
    const sharing = room();
    render(reader(sharing));
    // Défilement sans geste (mise en place automatique) : rien n'est renvoyé.
    fireEvent.scroll(page());
    wait(200);
    expect(sharing.onView).not.toHaveBeenCalled();
    fireEvent.wheel(page());
    page().scrollTop = 50;
    fireEvent.scroll(page());
    wait(200);
    expect(sharing.onView).toHaveBeenCalledWith({ top: 100, codeTabs: [] });
  });

  it('transmet aussi un déplacement signalé par le navigateur avant le geste', () => {
    const sharing = room();
    render(reader(sharing));
    // Le navigateur peut déplacer la page avant d'annoncer la molette ou le doigt.
    for (const [move, top] of [
      [() => fireEvent.wheel(page()), 50],
      [() => fireEvent.touchMove(page()), 80],
    ] as const) {
      wait(1000);
      page().scrollTop = top;
      fireEvent.scroll(page());
      move();
      wait(200);
      expect(sharing.onView).toHaveBeenLastCalledWith({ top: top * 2, codeTabs: [] });
    }
  });

  it('sans la main, ne transmet rien et revient à la page partagée', () => {
    const sharing = room({ control: false, view: view(9) });
    render(reader(sharing));
    scrolls.mockClear();
    fireEvent.wheel(page());
    fireEvent.scroll(page());
    fireEvent.pointerMove(screen.getByRole('article'));
    wait(300);
    expect(sharing.onView).not.toHaveBeenCalled();
    expect(sharing.onCursor).not.toHaveBeenCalled();
    expect(scrolls).toHaveBeenCalledWith(expect.objectContaining({ top: 100 }));
    expect(page().getAttribute('aria-readonly')).toBe('true');
    expect(page().className).toContain('overflow-y-hidden');
  });

  it('montre le pointeur des autres et annonce les sections', () => {
    const sections = vi.fn();
    render(
      reader(
        room({ cursors: [{ userId: 9, name: 'Hery', pointer: { x: 1, y: 2 }, selection: null }] }),
        {
          onSections: sections,
        },
      ),
    );
    expect(screen.getByTestId('pointeur').textContent).toBe('Hery');
    expect(sections).toHaveBeenCalledWith(['Le cours']);
  });
});
