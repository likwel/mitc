import type { CallInfo } from '@formeo/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CallSession, CONNECT_MS, DISCONNECTED_MS, SILENCE_MS, type CallState } from '../lib/call';

class FakeSocket {
  static all: FakeSocket[] = [];
  onmessage: ((event: { data: string }) => void) | null = null;
  onclose: (() => void) | null = null;
  closedWith?: number;
  constructor(readonly url: string) {
    FakeSocket.all.push(this);
  }
  close(code?: number) {
    this.closedWith = code;
  }
  receive(event: string, data: unknown = {}) {
    this.onmessage?.({ data: JSON.stringify({ event, data }) });
  }
}

class FakePeer {
  static all: FakePeer[] = [];
  connectionState = 'new';
  signalingState = 'stable';
  localDescription: { toJSON: () => object } | null = null;
  restarts = 0;
  closed = false;
  onconnectionstatechange?: () => void;
  onicecandidate?: (event: { candidate: null }) => void;
  constructor() {
    FakePeer.all.push(this);
  }
  addTrack = () => ({});
  addTransceiver = () => {};
  restartIce() {
    this.restarts++;
  }
  close() {
    this.closed = true;
  }
  async setLocalDescription() {
    this.localDescription = { toJSON: () => ({ type: 'answer', sdp: 'v=0' }) };
  }
  async setRemoteDescription() {}
  async addIceCandidate() {}
  become(state: string) {
    this.connectionState = state;
    this.onconnectionstatechange?.();
  }
}

let posts: { url: string; body: Record<string, unknown> }[] = [];
let delivered = true;
beforeEach(() => {
  vi.useFakeTimers();
  FakeSocket.all = [];
  FakePeer.all = [];
  posts = [];
  delivered = true;
  vi.stubGlobal('WebSocket', FakeSocket);
  vi.stubGlobal('RTCPeerConnection', FakePeer);
  vi.stubGlobal(
    'MediaStream',
    class {
      getTracks = () => [];
      getAudioTracks = () => [];
      getVideoTracks = () => [];
    },
  );
  vi.stubGlobal('navigator', {
    mediaDevices: { getUserMedia: () => Promise.reject(new Error('aucun appareil')) },
  });
  vi.stubGlobal('fetch', (url: string, init: RequestInit) => {
    posts.push({ url, body: init.body ? JSON.parse(init.body as string) : {} });
    return Promise.resolve(
      url.endsWith('/ticket')
        ? Response.json({ ticket: 't' })
        : url.endsWith('/signal')
          ? Response.json({ delivered })
          : new Response(null, { status: 204 }),
    );
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms);
const people = (...ids: number[]) => ({
  participants: ids.map((userId) => ({ userId, name: `Personne ${userId}`, away: false })),
});
/** Une salle à deux, la vidéo établie. « self » plus petit que l'autre : je relance. */
async function inCall(self = 2, other = 1, connected = true) {
  let state!: CallState;
  const session = new CallSession(
    { enrollmentId: 7, iceServers: [] } as unknown as CallInfo,
    (s) => (state = s),
  );
  void session.start();
  await wait(0);
  const socket = () => FakeSocket.all.at(-1)!;
  socket().receive('ready', { self, resumed: false });
  socket().receive('joined', { userId: other });
  socket().receive('room', people(self, other));
  if (connected) FakePeer.all[0]!.become('connected');
  await wait(0);
  /** Le serveur reste bavard : le canal est vivant. */
  const live = async (ms: number) => {
    for (let past = 0; past < ms; past += 1000) {
      socket().receive('ping');
      await wait(1000);
    }
  };
  return { session, socket, state: () => state, live };
}
const signals = () => posts.filter((p) => p.url.endsWith('/signal'));

describe('stabilité de l’appel', () => {
  it('garde la vidéo quand seul le canal vers le serveur se coupe', async () => {
    const t = await inCall();
    t.socket().onclose!();
    expect(t.state()).toMatchObject({ status: 'connected', offline: true });
    await wait(500);
    expect(FakeSocket.all).toHaveLength(2);
    // La même session : le serveur reconnaît cet écran.
    const sessions = posts.filter((p) => p.url.endsWith('/ticket')).map((p) => p.body.session);
    expect(new Set(sessions).size).toBe(1);
    t.socket().receive('ready', { self: 2, resumed: true });
    t.socket().receive('room', people(2, 1));
    expect(t.state()).toMatchObject({ status: 'connected', offline: false });
    expect(FakePeer.all).toHaveLength(1);
    expect(FakePeer.all[0]!.closed).toBe(false);
  });

  it('repart de zéro quand le serveur a perdu la salle', async () => {
    const t = await inCall();
    t.socket().onclose!();
    await wait(500);
    t.socket().receive('ready', { self: 2, resumed: false });
    expect(FakePeer.all[0]!.closed).toBe(true);
  });

  it('abandonne un canal muet et en ouvre un autre', async () => {
    const t = await inCall();
    await t.live(SILENCE_MS * 3);
    expect(FakeSocket.all).toHaveLength(1);
    await wait(SILENCE_MS + 600);
    expect(FakeSocket.all[0]!.closedWith).toBe(4001);
    expect(FakeSocket.all).toHaveLength(2);
  });

  it('réessaie aussitôt quand le réseau revient', async () => {
    const t = await inCall();
    for (let i = 0; i < 5; i++) {
      t.socket().onclose!();
      await wait(8000);
    }
    const before = FakeSocket.all.length;
    t.socket().onclose!();
    window.dispatchEvent(new Event('online'));
    await wait(0);
    expect(FakeSocket.all).toHaveLength(before + 1);
  });

  it('relance la liaison vidéo interrompue, tout de suite si elle a échoué', async () => {
    const t = await inCall();
    const [peer] = FakePeer.all;
    peer!.become('disconnected');
    expect(peer!.restarts).toBe(0);
    await t.live(DISCONNECTED_MS);
    expect(peer!.restarts).toBe(1);
    peer!.become('connected');
    await t.live(CONNECT_MS * 2);
    expect(peer!.restarts).toBe(1);
    peer!.become('failed');
    expect(peer!.restarts).toBe(2);
  });

  it('recrée la liaison qui ne s’établit pas, d’un seul côté', async () => {
    const first = await inCall(1, 2, false);
    await first.live(CONNECT_MS * 3 + 1000);
    expect(FakePeer.all.length).toBeGreaterThan(1);
    expect(FakePeer.all[0]!.closed).toBe(true);
    first.session.leave();

    FakePeer.all = [];
    const second = await inCall(2, 1, false);
    await second.live(CONNECT_MS * 5);
    expect(FakePeer.all).toHaveLength(1);
    expect(FakePeer.all[0]!.restarts).toBeGreaterThan(2);
  });

  it('renvoie la négociation qui n’a pas pu être remise', async () => {
    const t = await inCall();
    delivered = false;
    FakePeer.all[0]!.onicecandidate!({ candidate: null });
    await t.live(3500);
    expect(signals().length).toBeGreaterThan(2);
    delivered = true;
    await t.live(9000);
    const sent = signals().length;
    await t.live(20_000);
    expect(signals()).toHaveLength(sent);
    expect(signals()[0]!.body).toMatchObject({
      to: 1,
      message: { candidate: null, connection: expect.any(String) },
    });
  });

  it('refait sa liaison quand l’autre a refait la sienne', async () => {
    const t = await inCall();
    const offer = (connection: string) =>
      t.socket().receive('signal', {
        from: 1,
        message: { connection, description: { type: 'offer', sdp: 'v=0' } },
      });
    offer('premiere-connexion');
    await wait(0);
    offer('premiere-connexion');
    await wait(0);
    expect(FakePeer.all).toHaveLength(1);
    // Un reste de l'ancienne connexion est ignoré.
    offer('seconde-connexion');
    await wait(0);
    expect(FakePeer.all).toHaveLength(2);
    expect(FakePeer.all[0]!.closed).toBe(true);
    t.socket().receive('signal', {
      from: 1,
      message: { connection: 'premiere-connexion', candidate: null },
    });
    await wait(0);
    expect(FakePeer.all).toHaveLength(2);
  });
});
