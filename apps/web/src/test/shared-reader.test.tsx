import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SharedReader, SHEET_WIDTH, type Sharing } from '../components/SharedReader';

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
    view_.unmount();
    render(reader(null));
    expect(sheet().width).toBe('360px');
    expect(sheet().transform).toBe('scale(1)');
  });

  it('annonce la hauteur de son écran et montre la zone commune à tous', () => {
    const sharing = room({ frame: 800 });
    render(reader(sharing));
    wait(200);
    // 600 points à l'échelle 0,5.
    expect(sharing.onFrame).toHaveBeenCalledWith(1200);
    // Un autre écran n'en montre que 800 : la page s'arrête au même endroit.
    expect(page().style.height).toBe('400px');
    expect(screen.getByText(/Fin de la zone partagée/)).toBeTruthy();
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
