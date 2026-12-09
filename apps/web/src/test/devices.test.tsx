import type { CallInfo } from '@formeo/shared';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CallPanel, type Call } from '../components/CallRoom';
import { ToastProvider } from '../components/Toast';
import { CallSession, type CallState } from '../lib/call';
import { detect, failure, openDevices, type Kind } from '../lib/devices';

class FakeStream {
  constructor(private tracks: FakeTrack[] = []) {}
  getTracks = () => [...this.tracks];
  getAudioTracks = () => this.tracks.filter((t) => t.kind === 'audio');
  getVideoTracks = () => this.tracks.filter((t) => t.kind === 'video');
  addTrack = (track: FakeTrack) => void this.tracks.push(track);
  removeTrack = (track: FakeTrack) => {
    this.tracks = this.tracks.filter((t) => t !== track);
  };
}
class FakeTrack {
  readyState = 'live';
  enabled = true;
  stopped = false;
  onended: (() => void) | null = null;
  constructor(readonly kind: Kind) {}
  stop() {
    this.stopped = true;
  }
}

/** Un navigateur : ses autorisations, ses appareils, et ce qu'il refuse d'ouvrir. */
let permissions: Record<string, string>;
let inputs: Kind[];
let refused: Partial<Record<Kind, string>>;
let asked: string[];
let changed: Record<string, () => void>;
let tracks: FakeTrack[];

const error = (name: string) => Object.assign(new Error(name), { name });

beforeEach(() => {
  // L'environnement de test ne connaît pas les fenêtres modales.
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  permissions = { camera: 'prompt', microphone: 'prompt' };
  inputs = ['audio', 'video'];
  refused = {};
  asked = [];
  changed = {};
  tracks = [];
  vi.stubGlobal('MediaStream', FakeStream);
  vi.stubGlobal('navigator', {
    permissions: {
      query: ({ name }: { name: string }) =>
        Promise.resolve({
          get state() {
            return permissions[name];
          },
          addEventListener: (_: string, listener: () => void) => (changed[name] = listener),
          removeEventListener: () => {},
        }),
    },
    mediaDevices: {
      enumerateDevices: () =>
        Promise.resolve(inputs.map((kind) => ({ kind: `${kind}input`, label: '' }))),
      getUserMedia: (constraints: Partial<Record<Kind, boolean>>) => {
        const kinds = (['audio', 'video'] as const).filter((kind) => constraints[kind]);
        asked.push(kinds.join('+'));
        const failed = kinds.find((kind) => refused[kind]);
        if (failed) return Promise.reject(error(refused[failed]!));
        const opened = kinds.map((kind) => new FakeTrack(kind));
        tracks.push(...opened);
        return Promise.resolve(new FakeStream(opened));
      },
    },
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('détection de la caméra et du micro', () => {
  it('lit l’état sans ouvrir les appareils', async () => {
    permissions = { camera: 'denied', microphone: 'granted' };
    expect([await detect('video'), await detect('audio')]).toEqual(['denied', 'granted']);
    permissions.camera = 'prompt';
    inputs = ['audio'];
    expect(await detect('video')).toBe('missing');
    expect(asked).toEqual([]);
  });

  it('dit pourquoi une ouverture échoue', async () => {
    permissions = { camera: 'denied', microphone: 'prompt' };
    expect(await failure('video', error('NotAllowedError'))).toBe('denied');
    // Question fermée sans réponse : elle sera reposée.
    expect(await failure('audio', error('NotAllowedError'))).toBe('prompt');
    expect(await failure('audio', error('NotFoundError'))).toBe('missing');
    expect(await failure('audio', error('NotReadableError'))).toBe('busy');
  });

  it('ouvre ce qui peut l’être, et ne repose pas aussitôt une question fermée', async () => {
    refused = { video: 'NotReadableError' };
    const partial = await openDevices();
    expect(partial.stream.getTracks().map((t) => t.kind)).toEqual(['audio']);
    expect(partial.problems).toEqual({ video: 'busy' });

    asked = [];
    refused = { audio: 'NotAllowedError', video: 'NotAllowedError' };
    expect((await openDevices()).problems).toEqual({ audio: 'prompt', video: 'prompt' });
    expect(asked).toEqual(['audio+video']);
  });
});

function show(state?: Partial<CallState>) {
  const connectDevices = vi.fn(() => Promise.resolve());
  const call = {
    live: !!state,
    state: state && { status: 'waiting', streams: {}, problems: {}, ...state },
    room: null,
    session: { current: { connectDevices } },
  } as unknown as Call;
  render(
    <ToastProvider>
      <CallPanel info={{ peerName: 'Njara' } as CallInfo} call={call} />
    </ToastProvider>,
  );
  return connectDevices;
}
const LIST = { name: 'Autorisations de la caméra et du micro' };
/** Le statut de la colonne vidéo (la fenêtre a le sien). */
const status = () =>
  screen.getAllByRole('list', LIST).find((list) => !list.closest('dialog'))!.textContent;
const modal = () => screen.queryByRole('dialog');

describe('statut à l’ouverture de la visio', () => {
  it('demande l’autorisation dans une fenêtre, qui se ferme une fois l’accès donné', async () => {
    show();
    const dialog = await screen.findByRole('dialog', { name: 'Autorisez la caméra et le micro' });
    // La fenêtre ne pose pas elle-même la question du navigateur.
    expect(asked).toEqual([]);
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Autoriser la caméra et le micro' }),
    );
    await waitFor(() => expect(modal()).toBeNull());
    expect(status()).toBe('Caméra autoriséeMicro autorisé');
    // L'essai ne laisse rien allumé.
    expect(tracks.every((track) => track.stopped)).toBe(true);
    expect(screen.queryByRole('button', { name: /Autoriser|Vérifier/ })).toBeNull();
  });

  it('ne nomme que l’appareil concerné, et « Plus tard » ne la fait pas revenir', async () => {
    permissions = { camera: 'prompt', microphone: 'granted' };
    show();
    const dialog = await screen.findByRole('dialog', { name: 'Autorisez la caméra' });
    expect(within(dialog).getByRole('button', { name: 'Autoriser la caméra' })).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Plus tard' }));
    expect(modal()).toBeNull();
    permissions.camera = 'denied';
    await act(async () => changed.camera!());
    await waitFor(() => expect(status()).toBe('Caméra bloquéeMicro autorisé'));
    expect(modal()).toBeNull();
  });

  it('explique un blocage, et suit tout seul le changement fait dans le navigateur', async () => {
    permissions = { camera: 'denied', microphone: 'granted' };
    show();
    const dialog = await screen.findByRole('dialog', { name: 'Autorisez la caméra' });
    expect(within(dialog).getByText(/touchez l’icône à gauche de l’adresse/)).toBeTruthy();
    permissions.camera = 'granted';
    await act(async () => changed.camera!());
    await waitFor(() => expect(modal()).toBeNull());
    expect(status()).toBe('Caméra autoriséeMicro autorisé');
  });

  it('ne s’ouvre pas quand tout est autorisé', async () => {
    permissions = { camera: 'granted', microphone: 'granted' };
    show();
    await waitFor(() => expect(status()).toBe('Caméra autoriséeMicro autorisé'));
    expect(modal()).toBeNull();
  });

  it('signale dans la fenêtre un appareil non détecté, et se réessaie dans la même', async () => {
    permissions = { camera: 'granted', microphone: 'granted' };
    inputs = ['audio'];
    refused = { video: 'NotFoundError' };
    show();
    const dialog = await screen.findByRole('dialog', { name: 'La caméra n’est pas détectée' });
    expect(within(dialog).getByText(/ne pourra pas vous voir\./)).toBeTruthy();
    expect(within(dialog).getByText(/Non détecté : branchez l’appareil/)).toBeTruthy();
    expect(status()).toBe('Caméra non détectéeMicro autorisé');

    // Toujours débranchée : la même fenêtre le dit, sans se fermer.
    fireEvent.click(within(dialog).getByRole('button', { name: 'Réessayer' }));
    expect(await within(dialog).findByText(/Rien n’a changé/)).toBeTruthy();
    expect(modal()).toBe(dialog);

    // Branchée : le même bouton la retrouve et la fenêtre se ferme.
    inputs = ['audio', 'video'];
    refused = {};
    fireEvent.click(within(dialog).getByRole('button', { name: 'Réessayer' }));
    await waitFor(() => expect(modal()).toBeNull());
    expect(status()).toBe('Caméra autoriséeMicro autorisé');
    expect(tracks.every((track) => track.stopped)).toBe(true);
  });

  it('passe de l’autorisation à la détection dans la même fenêtre', async () => {
    permissions = { camera: 'prompt', microphone: 'prompt' };
    inputs = ['audio'];
    refused = { video: 'NotFoundError' };
    show();
    // Pas de caméra : l'autorisation du micro passe d'abord.
    const dialog = await screen.findByRole('dialog', { name: 'Autorisez le micro' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Autoriser le micro' }));
    // Le micro est donné ; la caméra reste introuvable : la fenêtre change de sujet.
    await within(dialog).findByText('Caméra non détectée', { exact: false });
    expect(modal()).toBe(dialog);
    expect(screen.getByRole('dialog', { name: 'La caméra n’est pas détectée' })).toBe(dialog);
    expect(within(dialog).getByRole('button', { name: 'Réessayer' })).toBeTruthy();
  });

  it('dit aussi quand un appareil détecté ne s’ouvre pas', async () => {
    permissions = { camera: 'granted', microphone: 'granted' };
    inputs = ['audio'];
    refused = { video: 'NotFoundError' };
    show();
    const dialog = await screen.findByRole('dialog', { name: 'La caméra n’est pas détectée' });
    // Branchée, mais prise par une autre application.
    inputs = ['audio', 'video'];
    refused = { video: 'NotReadableError' };
    fireEvent.click(within(dialog).getByRole('button', { name: 'Réessayer' }));
    await within(dialog).findByText(/Indisponible : fermez les autres applications/);
    expect(screen.getByRole('dialog', { name: 'La caméra ne s’ouvre pas' })).toBe(dialog);
    expect(within(dialog).getByText(/ne pourra pas vous voir\./)).toBeTruthy();
  });

  it('en appel, montre l’appareil manquant et permet de l’activer', async () => {
    permissions = { camera: 'granted', microphone: 'granted' };
    const connect = show({ hasCamera: false, hasMicrophone: true, problems: { video: 'busy' } });
    await waitFor(() => expect(status()).toBe('Caméra indisponibleMicro autorisé'));
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }));
    expect(connect).toHaveBeenCalled();
    cleanup();
    // Tout est ouvert : rien à signaler.
    show({ hasCamera: true, hasMicrophone: true });
    expect(screen.queryByRole('list', { name: /Autorisations/ })).toBeNull();
  });
});

describe('appareil autorisé pendant l’appel', () => {
  it('le rejoint sans raccrocher', async () => {
    vi.stubGlobal('RTCPeerConnection', class {});
    vi.stubGlobal(
      'WebSocket',
      class {
        close() {}
      },
    );
    vi.stubGlobal('fetch', () => Promise.resolve(Response.json({ ticket: 't' })));
    permissions = { camera: 'denied', microphone: 'granted' };
    refused = { video: 'NotAllowedError' };
    let state!: CallState;
    const session = new CallSession(
      { enrollmentId: 7, iceServers: [] } as unknown as CallInfo,
      (next) => (state = next),
    );
    const starting = session.start();
    // La réponse à la question du navigateur ne doit pas ouvrir une seconde fois.
    await session.connectDevices();
    await starting;
    expect(asked).toEqual(['audio+video', 'audio', 'video']);
    expect(state).toMatchObject({ hasCamera: false, hasMicrophone: true });
    expect(state.problems).toEqual({ video: 'denied' });

    permissions.camera = 'granted';
    refused = {};
    asked = [];
    await session.connectDevices();
    expect(asked).toEqual(['video']);
    expect(state).toMatchObject({ hasCamera: true, camera: true, problems: {} });
    expect(state.local.getTracks().map((t) => t.kind)).toEqual(['audio', 'video']);
    session.leave();
    expect(tracks.every((track) => track.stopped)).toBe(true);
  });
});
