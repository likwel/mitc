import type { CallInfo } from '@formeo/shared';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { CallPanel, type Call } from '../components/CallRoom';
import { Detachable } from '../components/CallHost';
import { fit } from '../components/DetachedVideo';
import { ToastProvider } from '../components/Toast';

beforeAll(() => {
  // jsdom ne connaît pas les flux vidéo.
  Object.defineProperty(HTMLMediaElement.prototype, 'srcObject', {
    configurable: true,
    set: () => {},
  });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const person = (userId: number, name: string) => ({
  userId,
  name,
  avatarUrl: null,
  role: userId === 1 ? 'INSTRUCTOR' : 'LEARNER',
  control: true,
  requesting: false,
  wants: null,
  video: true,
  audio: true,
});

const session = { toggleMicrophone: vi.fn(), toggleCamera: vi.fn(), leave: vi.fn() };

function call(status = 'connected'): Call {
  const me = person(2, 'Fanja');
  const live = status !== 'ended';
  return {
    live,
    state: {
      status,
      local: undefined,
      streams: { 1: {} },
      camera: true,
      hasCamera: true,
      microphone: true,
      hasMicrophone: true,
      sharing: false,
      notice: null,
    },
    room: live
      ? { self: 2, group: false, waiting: [], participants: [person(1, 'Njara'), me] }
      : null,
    me,
    session: { current: session },
    join: () => {},
  } as unknown as Call;
}

const info = { peerName: 'Njara', enrollmentId: 7 } as CallInfo;
const hungUp = vi.fn();

const view = (value: Call, inRoom = true) => (
  <ToastProvider>
    <Detachable call={value} info={info} inRoom={inRoom}>
      <CallPanel info={info} call={value} onHangUp={hungUp} />
    </Detachable>
  </ToastProvider>
);

const button = (name: string) => screen.getByRole('button', { name });
const floating = () => screen.queryByRole('region', { name: 'Vidéo détachée' });
const place = () => {
  const { left, top, width, height } = floating()!.style;
  return [left, top, width, height].map((value) => parseInt(value, 10));
};

/** Une autre fenêtre : son propre document, et les évènements qu'on lui envoie. */
function otherWindow(pointer = 'fine') {
  const target = Object.assign(new EventTarget(), {
    document: document.implementation.createHTMLDocument(),
    close: vi.fn(),
  });
  vi.stubGlobal('matchMedia', () => ({ matches: pointer === 'fine' }));
  const open = vi.spyOn(window, 'open').mockReturnValue(target as unknown as Window);
  return { target, open, page: within(target.document.body) };
}

describe('vidéo détachée dans la page', () => {
  it('sort de la colonne sans interrompre le son, puis y revient', () => {
    render(view(call()));
    const sound = screen.getByLabelText('Son de Njara');
    fireEvent.click(button('Détacher la vidéo'));
    expect(within(floating()!).getByLabelText('Vidéo de Njara')).toBeTruthy();
    expect(floating()!.parentElement).toBe(document.body);
    expect(screen.getByText('Vidéo détachée dans la page')).toBeTruthy();
    // Le même élément joue toujours : rien n'a été recréé.
    expect(screen.getByLabelText('Son de Njara')).toBe(sound);
    // L'image ne porte pas le son, sans quoi on entendrait tout en double.
    expect((screen.getByLabelText('Vidéo de Njara') as HTMLVideoElement).muted).toBe(true);
    fireEvent.click(button('Rattacher la vidéo'));
    expect(floating()).toBeNull();
    expect(screen.getByLabelText('Vidéo de Njara')).toBeTruthy();
    expect(screen.getByLabelText('Son de Njara')).toBe(sound);
  });

  it('se déplace et se redimensionne à la souris et au clavier, sans sortir de l’écran', () => {
    render(view(call()));
    fireEvent.click(button('Détacher la vidéo'));
    const [x, y, width, height] = place();
    const bar = button('Déplacer la vidéo');
    fireEvent.pointerDown(bar, { button: 0, pointerId: 1, clientX: 100, clientY: 100 });
    fireEvent.pointerMove(bar, { pointerId: 1, clientX: 300, clientY: 40 });
    fireEvent.pointerUp(bar, { pointerId: 1 });
    expect(place()).toEqual([x! + 200, y! - 60, width, height]);
    // Relâché, le pointeur ne l'entraîne plus.
    fireEvent.pointerMove(bar, { pointerId: 1, clientX: 900, clientY: 900 });
    expect(place()[0]).toBe(x! + 200);
    fireEvent.keyDown(bar, { key: 'ArrowRight' });
    expect(place()[0]).toBe(x! + 224);

    const corner = button('Redimensionner la vidéo');
    fireEvent.pointerDown(corner, { button: 0, pointerId: 1, clientX: 0, clientY: 0 });
    fireEvent.pointerMove(corner, { pointerId: 1, clientX: 100, clientY: -40 });
    fireEvent.pointerUp(corner, { pointerId: 1 });
    expect(place().slice(2)).toEqual([width! + 100, height! - 40]);
    fireEvent.keyDown(corner, { key: 'ArrowDown' });
    expect(place()[3]).toBe(height! - 16);

    // Tirée hors de l'écran, elle s'arrête au bord ; trop réduite, à sa taille minimale.
    fireEvent.pointerDown(bar, { button: 0, pointerId: 1, clientX: 0, clientY: 0 });
    fireEvent.pointerMove(bar, { pointerId: 1, clientX: 5000, clientY: -5000 });
    fireEvent.pointerUp(bar, { pointerId: 1 });
    expect(place()[0]).toBe(window.innerWidth - place()[2]!);
    expect(place()[1]).toBe(0);
    expect(fit({ x: -50, y: -50, width: 10, height: 10 })).toEqual({
      x: 0,
      y: 0,
      width: 260,
      height: 200,
    });
  });
});

describe('commandes de la vidéo détachée', () => {
  it('raccrochent comme celles de la salle, chronomètre compris', () => {
    render(view(call()));
    fireEvent.click(button('Détacher la vidéo'));
    fireEvent.click(within(floating()!).getByRole('button', { name: 'Raccrocher' }));
    expect(session.leave).toHaveBeenCalledOnce();
    expect(hungUp).toHaveBeenCalledOnce();
  });
});

describe('vidéo dans une autre fenêtre', () => {
  it('y affiche l’image et des commandes qui agissent sur l’appel', async () => {
    const { target, open, page } = otherWindow();
    render(view(call()));
    await act(async () => fireEvent.click(button('Ouvrir dans une autre fenêtre')));
    expect(open).toHaveBeenCalledOnce();
    expect(page.getByLabelText('Vidéo de Njara')).toBeTruthy();
    expect(screen.queryByLabelText('Vidéo de Njara')).toBeNull();
    expect(screen.getByLabelText('Son de Njara')).toBeTruthy();
    // Un vrai clic : l'évènement part du document de l'autre fenêtre.
    act(() => page.getByLabelText('Couper le micro').click());
    expect(session.toggleMicrophone).toHaveBeenCalledOnce();
    // Le partage d'écran n'est accordé qu'à un clic dans la page.
    expect(page.queryByLabelText('Partager mon écran')).toBeNull();
    expect(button('Partager mon écran')).toBeTruthy();

    // La fenêtre est fermée à la main : la vidéo revient.
    act(() => void target.dispatchEvent(new Event('pagehide')));
    expect(screen.getByLabelText('Vidéo de Njara')).toBeTruthy();
    expect(screen.queryByText('Vidéo dans une autre fenêtre')).toBeNull();
  });

  it('se ferme avec « Rattacher », à la fin de l’appel et en quittant la salle', async () => {
    const { target } = otherWindow();
    const { rerender, unmount } = render(view(call()));
    const detach = () => act(async () => fireEvent.click(button('Ouvrir dans une autre fenêtre')));
    await detach();
    fireEvent.click(button('Rattacher'));
    expect(target.close).toHaveBeenCalledTimes(1);
    await detach();
    rerender(view(call('ended')));
    expect(target.close).toHaveBeenCalledTimes(2);
    rerender(view(call()));
    expect(screen.getByLabelText('Vidéo de Njara')).toBeTruthy();
    await detach();
    unmount();
    expect(target.close).toHaveBeenCalledTimes(3);
  });

  it('reste dans la page quand le navigateur bloque la fenêtre', async () => {
    const { open } = otherWindow();
    open.mockReturnValue(null);
    render(view(call()));
    await act(async () => fireEvent.click(button('Ouvrir dans une autre fenêtre')));
    expect(floating()).toBeTruthy();
    expect(screen.getByText(/Le navigateur a bloqué la fenêtre/)).toBeTruthy();
  });

  it('utilise la fenêtre toujours visible quand le navigateur la propose', async () => {
    const { target, open, page } = otherWindow();
    const requestWindow = vi.fn(async () => target as unknown as Window);
    vi.stubGlobal('documentPictureInPicture', { requestWindow });
    render(view(call()));
    await act(async () => fireEvent.click(button('Ouvrir dans une autre fenêtre')));
    expect(requestWindow).toHaveBeenCalledOnce();
    expect(open).not.toHaveBeenCalled();
    expect(page.getByLabelText('Vidéo de Njara')).toBeTruthy();
  });

  it('n’est pas proposée sur un écran tactile, où elle cacherait le cours', () => {
    otherWindow('coarse');
    render(view(call()));
    expect(screen.queryByRole('button', { name: 'Ouvrir dans une autre fenêtre' })).toBeNull();
    expect(button('Détacher la vidéo')).toBeTruthy();
  });
});
