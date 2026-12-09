import type { CallInfo } from '@formeo/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Link, Route, Routes, useLocation } from 'react-router';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { CallProvider, useCall } from '../components/CallHost';
import { CallPanel } from '../components/CallRoom';
import { ToastProvider } from '../components/Toast';

const sessions: FakeSession[] = [];

class FakeSession {
  state = {
    status: 'connecting',
    local: undefined,
    streams: { 1: {} },
    camera: true,
    hasCamera: true,
    microphone: true,
    hasMicrophone: true,
    sharing: false,
    notice: null,
    room: null as unknown,
  };
  leave = vi.fn(() => this.set({ status: 'ended', room: null }));
  toggleMicrophone = vi.fn();
  toggleCamera = vi.fn();
  constructor(
    public info: CallInfo,
    private onChange: (state: unknown) => void,
  ) {
    sessions.push(this);
  }
  set(patch: object) {
    this.state = { ...this.state, ...patch };
    this.onChange(this.state);
  }
  async start() {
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
    this.set({
      status: 'connected',
      room: {
        self: 2,
        group: false,
        waiting: [],
        participants: [person(1, 'Njara'), person(2, 'Fanja')],
      },
    });
  }
}

vi.mock('../lib/call', () => ({
  CLOSED: ['replaced', 'lost', 'ended', 'rejected', 'full'],
  CallSession: class {
    constructor(info: CallInfo, onChange: (state: unknown) => void) {
      return new FakeSession(info, onChange);
    }
  },
}));

beforeAll(() => {
  Object.defineProperty(HTMLMediaElement.prototype, 'srcObject', {
    configurable: true,
    set: () => {},
  });
});
beforeEach(() => {
  sessions.length = 0;
});
afterEach(cleanup);

const info = (enrollmentId: number) => ({ peerName: 'Njara', enrollmentId }) as CallInfo;

function Room({ id }: { id: number }) {
  const call = useCall(info(id));
  return (
    <div>
      <p>{call.live ? 'appel en cours' : 'pas d’appel'}</p>
      <CallPanel info={info(id)} call={call} />
    </div>
  );
}

function Where() {
  return <p data-testid="where">{useLocation().pathname}</p>;
}

function app(client = new QueryClient()) {
  client.setQueryData(['me'], { id: 2 });
  render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <MemoryRouter initialEntries={['/visio/7']}>
          <CallProvider>
            <Where />
            <Link to="/ailleurs">Autre page</Link>
            <Link to="/visio/8">Autre salle</Link>
            <Routes>
              <Route path="/visio/7" element={<Room id={7} />} />
              <Route path="/visio/8" element={<Room id={8} />} />
              <Route path="/ailleurs" element={<p>Une autre page</p>} />
            </Routes>
          </CallProvider>
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  );
  return client;
}

const floating = () => screen.queryByRole('region', { name: 'Vidéo détachée' });
const join = () =>
  act(() => void fireEvent.click(screen.getByRole('button', { name: /Rejoindre/ })));
const leavePage = () => fireEvent.click(screen.getByRole('link', { name: 'Autre page' }));

describe('appel qui survit au changement de page', () => {
  it('continue en petite fenêtre, son compris, quand on quitte la salle', () => {
    app();
    join();
    expect(screen.getByText('appel en cours')).toBeTruthy();
    expect(floating()).toBeNull();
    const sound = screen.getByLabelText('Son de Njara');

    leavePage();
    expect(screen.getByText('Une autre page')).toBeTruthy();
    expect(sessions[0]!.leave).not.toHaveBeenCalled();
    expect(within(floating()!).getByLabelText('Vidéo de Njara')).toBeTruthy();
    expect(within(floating()!).getByText('Visio · Njara')).toBeTruthy();
    // Le même élément joue toujours : le son n'a pas été interrompu.
    expect(screen.getByLabelText('Son de Njara')).toBe(sound);
  });

  it('ramène à la salle, où la vidéo reprend sa colonne sans avoir raccroché', () => {
    app();
    join();
    leavePage();
    fireEvent.click(
      within(floating()!).getByRole('button', { name: 'Retourner à la salle de cours' }),
    );
    expect(screen.getByTestId('where').textContent).toBe('/visio/7');
    expect(floating()).toBeNull();
    expect(screen.getByText('appel en cours')).toBeTruthy();
    expect(screen.getByLabelText('Vidéo de Njara')).toBeTruthy();
    expect(sessions).toHaveLength(1);
    expect(sessions[0]!.leave).not.toHaveBeenCalled();
  });

  it('se termine avec « Raccrocher » de la petite fenêtre', () => {
    app();
    join();
    leavePage();
    fireEvent.click(within(floating()!).getByRole('button', { name: 'Raccrocher' }));
    expect(sessions[0]!.leave).toHaveBeenCalledOnce();
    expect(floating()).toBeNull();
    expect(screen.queryByLabelText('Son de Njara')).toBeNull();
  });

  it('raccroche à la déconnexion', async () => {
    const client = app();
    join();
    leavePage();
    await act(async () => {
      client.setQueryData(['me'], null);
      // Le cache prévient les pages au tour suivant.
      await new Promise((resolve) => setTimeout(resolve, 10));
    });
    expect(sessions[0]!.leave).toHaveBeenCalledOnce();
    expect(floating()).toBeNull();
  });

  it('ne présente pas l’appel d’une salle dans une autre, mais le garde en petite fenêtre', () => {
    app();
    join();
    fireEvent.click(screen.getByRole('link', { name: 'Autre salle' }));
    expect(screen.getByText('pas d’appel')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Rejoindre/ })).toBeTruthy();
    expect(sessions[0]!.leave).not.toHaveBeenCalled();
    expect(floating()).toBeTruthy();
    // Rejoindre ici raccroche l'autre salle.
    join();
    expect(sessions[0]!.leave).toHaveBeenCalledOnce();
    expect(sessions).toHaveLength(2);
    expect(screen.getByText('appel en cours')).toBeTruthy();
    expect(floating()).toBeNull();
  });

  it('oublie un appel fini hors de sa salle : la salle rouverte propose de rejoindre', () => {
    app();
    join();
    leavePage();
    fireEvent.click(within(floating()!).getByRole('button', { name: 'Raccrocher' }));
    act(() => void window.history.pushState({}, '', '/'));
    fireEvent.click(screen.getByRole('link', { name: 'Autre salle' }));
    fireEvent.click(screen.getByRole('link', { name: 'Autre page' }));
    expect(screen.queryByText('Appel terminé.')).toBeNull();
  });
});
