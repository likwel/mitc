import { emptyBoard, type BoardOp, type CallInfo } from '@formeo/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CallSession,
  TYPING_FORGET_MS,
  TYPING_IDLE_MS,
  TYPING_REPEAT_MS,
  type CallState,
} from '../lib/call';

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

let tickets = 0;
beforeEach(() => {
  vi.useFakeTimers();
  FakeSocket.all = [];
  tickets = 0;
  vi.stubGlobal('WebSocket', FakeSocket);
  vi.stubGlobal('RTCPeerConnection', class {});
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
  vi.stubGlobal('fetch', (url: string) =>
    Promise.resolve(
      url.endsWith('/ticket')
        ? Response.json({ ticket: `ticket-${++tickets}` })
        : new Response(null, { status: 204 }),
    ),
  );
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

async function start() {
  let state!: CallState;
  const session = new CallSession(
    { enrollmentId: 7, iceServers: [] } as unknown as CallInfo,
    (s) => {
      state = s;
    },
  );
  void session.start();
  await vi.advanceTimersByTimeAsync(0);
  return { session, state: () => state, socket: () => FakeSocket.all.at(-1)! };
}

const hello = { id: 1, from: 1, name: 'Njara', role: 'INSTRUCTOR', text: 'Bonjour', sentAt: '' };

describe('canal en direct', () => {
  it('ouvre un WebSocket avec un ticket, et revient après une coupure', async () => {
    const t = await start();
    expect(t.socket().url).toMatch(/^ws:\/\/[^/]+\/api\/calls\/socket\?ticket=ticket-1$/);
    t.socket().receive('ready', { self: 2 });
    t.socket().receive('chat', hello);
    t.socket().receive('view', { lessonId: 3, top: 40, codeTabs: [], from: 1, seq: 1 });
    expect(t.state().view).toMatchObject({ lessonId: 3, top: 40 });

    t.socket().onclose!();
    expect(t.state().status).toBe('joining');
    // La discussion reste affichée pendant la reconnexion.
    expect(t.state().chat).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(500);
    expect(FakeSocket.all).toHaveLength(2);
    expect(t.socket().url).toMatch(/ticket-2$/);
    t.socket().receive('ready', { self: 2 });
    expect(t.state().status).toBe('waiting');
  });

  it('redonne la hauteur de son écran après une coupure : la zone partagée revient', async () => {
    const t = await start();
    const heights: unknown[] = [];
    vi.stubGlobal('fetch', (url: string, init: RequestInit) => {
      if (url.endsWith('/frame')) heights.push(JSON.parse(init.body as string));
      return Promise.resolve(
        url.endsWith('/ticket')
          ? Response.json({ ticket: 'encore' })
          : new Response(null, { status: 204 }),
      );
    });
    t.socket().receive('ready', { self: 2 });
    await t.session.frame(480);
    expect(heights).toEqual([{ height: 480 }]);
    // Le serveur a redémarré : il ne connaît plus aucun écran.
    t.socket().onclose!();
    await vi.advanceTimersByTimeAsync(500);
    t.socket().receive('ready', { self: 2 });
    await vi.advanceTimersByTimeAsync(0);
    expect(heights).toEqual([{ height: 480 }, { height: 480 }]);
  });

  it('dit que j’écris sans un envoi par lettre, puis que j’ai cessé', async () => {
    const t = await start();
    const sent: unknown[] = [];
    vi.stubGlobal('fetch', (url: string, init: RequestInit) => {
      if (url.endsWith('/typing')) sent.push(JSON.parse(init.body as string).typing);
      return Promise.resolve(new Response(null, { status: 204 }));
    });
    t.socket().receive('ready', { self: 2 });
    for (const draft of ['B', 'Bo', 'Bon']) t.session.typed(draft);
    await vi.advanceTimersByTimeAsync(0);
    expect(sent).toEqual([true]);
    await vi.advanceTimersByTimeAsync(TYPING_REPEAT_MS);
    t.session.typed('Bonj');
    await vi.advanceTimersByTimeAsync(0);
    expect(sent).toEqual([true, true]);
    // Un silence : l'indication se retire seule.
    await vi.advanceTimersByTimeAsync(TYPING_IDLE_MS);
    expect(sent).toEqual([true, true, false]);
    // Champ vidé ou message envoyé : de même, une seule fois.
    t.session.typed('A');
    t.session.typed('');
    await vi.advanceTimersByTimeAsync(0);
    await t.session.chat('Fini');
    expect(sent).toEqual([true, true, false, true, false]);
  });

  it('montre qui écrit, jusqu’à son message, son départ ou un long silence', async () => {
    const t = await start();
    t.socket().receive('ready', { self: 2 });
    const writing = () => t.state().typing.map((writer) => writer.name);
    const writes = (from: number, name: string, typing = true) =>
      t.socket().receive('typing', { from, name, typing });
    writes(1, 'Njara');
    writes(3, 'Toky');
    writes(1, 'Njara');
    expect(writing()).toEqual(['Toky', 'Njara']);
    t.socket().receive('chat', hello);
    expect(writing()).toEqual(['Toky']);
    t.socket().receive('left', { userId: 3 });
    expect(writing()).toEqual([]);
    writes(3, 'Toky');
    writes(3, 'Toky', false);
    expect(writing()).toEqual([]);
    writes(3, 'Toky');
    await vi.advanceTimersByTimeAsync(TYPING_FORGET_MS);
    expect(writing()).toEqual([]);
  });

  it('abandonne après plusieurs essais sans succès', async () => {
    const t = await start();
    for (let i = 0; i < 41; i++) {
      t.socket().onclose!();
      await vi.advanceTimersByTimeAsync(8000);
    }
    expect(t.state().status).toBe('lost');
  });

  const stroke = (id: string, x: number): BoardOp => ({
    type: 'stroke',
    pageId: 'page-1',
    stroke: { id, color: '#111827', width: 6, erase: false, points: [[x, x]] },
  });
  const drawn = (state: CallState) => state.board.pages[0]!.elements.map((e) => e.id);

  it('dessine aussitôt, puis transmet les changements dans l’ordre en regroupant les points', async () => {
    const t = await start();
    t.socket().receive('ready', { self: 2 });
    const sent: BoardOp[] = [];
    let release = () => {};
    vi.stubGlobal('fetch', (_url: string, init: RequestInit) => {
      sent.push(JSON.parse(init.body as string) as BoardOp);
      return new Promise<Response>((resolve) => {
        release = () => resolve(new Response(null, { status: 204 }));
      });
    });
    t.session.board(stroke('a', 1));
    await vi.advanceTimersByTimeAsync(0);
    // Pendant que le premier envoi attend, les points suivants se regroupent.
    t.session.board(stroke('a', 2));
    t.session.board(stroke('a', 3));
    t.session.board({ type: 'delete', pageId: 'page-1', ids: ['a'] });
    expect(drawn(t.state())).toEqual([]);
    for (let i = 0; i < 3; i++) {
      release();
      await vi.advanceTimersByTimeAsync(0);
    }
    expect(sent.map((op) => (op.type === 'stroke' ? op.stroke.points : op.type))).toEqual([
      [[1, 1]],
      [
        [2, 2],
        [3, 3],
      ],
      'delete',
    ]);

    t.socket().receive('board-op', { op: stroke('b', 9), from: 1 });
    expect(drawn(t.state())).toEqual(['b']);
    t.socket().receive('board-op', { op: { type: 'open', open: true }, from: 1 });
    expect(t.state().board.open).toBe(true);
  });

  it('ne bouge rien au retour de mes propres changements, même tardif', async () => {
    const t = await start();
    t.socket().receive('ready', { self: 2 });
    const box = {
      kind: 'shape' as const,
      id: 'forme',
      shape: 'rectangle' as const,
      x: 0,
      y: 0,
      w: 50,
      h: 50,
      color: '#111827' as const,
      width: 3,
      text: '',
    };
    const put: BoardOp = { type: 'put', pageId: 'page-1', elements: [box] };
    t.session.board(put);
    // Réseau lent : je gomme sur la forme avant que son retour arrive.
    t.session.board(stroke('gomme', 1));
    // Le serveur la renvoie telle qu'il l'a lue, champs dans son ordre.
    const echoed = Object.fromEntries(Object.entries(box).reverse()) as typeof box;
    t.socket().receive('board-op', { op: { ...put, elements: [echoed] }, from: 2 });
    expect(drawn(t.state())).toEqual(['forme', 'gomme']);
    // La forme d'un autre, elle, passe au-dessus quand elle change.
    t.socket().receive('board-op', { op: { ...put, elements: [{ ...box, x: 9 }] }, from: 1 });
    expect(drawn(t.state())).toEqual(['gomme', 'forme']);
  });

  it('reprend l’ardoise du serveur quand un changement est refusé', async () => {
    const t = await start();
    t.socket().receive('ready', { self: 2 });
    const server = emptyBoard();
    server.pages[0]!.name = 'Chez les autres';
    vi.stubGlobal('fetch', (_url: string, init: RequestInit) =>
      Promise.resolve(
        init.method === 'POST'
          ? Response.json(
              { error: { code: 'no_control', message: 'Demandez la main.' } },
              { status: 403 },
            )
          : Response.json(server),
      ),
    );
    t.session.board(stroke('a', 1));
    expect(drawn(t.state())).toEqual(['a']);
    await vi.advanceTimersByTimeAsync(10);
    expect(t.state().board).toEqual(server);
    expect(t.state().boardProblem?.message).toBe('Demandez la main.');
    // Un changement impossible n'est pas même envoyé.
    t.session.board({ type: 'page.remove', pageId: 'page-1' });
    expect(t.state().boardProblem?.message).toMatch(/dernière page/);
  });

  it('reprend la discussion rendue par le serveur, et l’efface chez soi en raccrochant', async () => {
    const t = await start();
    t.socket().receive('ready', { self: 2 });
    t.socket().receive('chat-history', { messages: [hello] });
    t.socket().receive('chat', { ...hello, id: 2, text: 'Encore' });
    // Le même message ne s'affiche pas deux fois.
    t.socket().receive('chat', { ...hello, id: 2, text: 'Encore' });
    expect(t.state().chat.map((m) => m.id)).toEqual([1, 2]);

    // Serveur redémarré : son historique est vide, le mien reste, la suite s'y ajoute.
    t.socket().onclose!();
    await vi.advanceTimersByTimeAsync(500);
    t.socket().receive('ready', { self: 2 });
    t.socket().receive('chat-history', { messages: [] });
    t.socket().receive('chat', { ...hello, id: 3, text: 'De retour' });
    expect(t.state().chat.map((m) => m.id)).toEqual([1, 2, 3]);

    t.session.leave();
    expect(t.socket().closedWith).toBe(1000);
    expect(t.state()).toMatchObject({ status: 'ended', chat: [] });
    await vi.advanceTimersByTimeAsync(20_000);
    // Aucune reconnexion après un raccroché.
    expect(FakeSocket.all).toHaveLength(2);
  });

  it('n’envoie plus rien de la négociation vidéo après avoir raccroché', async () => {
    const posts: string[] = [];
    let release = () => {};
    const peers: { onicecandidate?: (event: object) => void; addTrack: unknown }[] = [];
    vi.stubGlobal(
      'RTCPeerConnection',
      class {
        constructor() {
          peers.push(this);
        }
        addTrack = () => ({});
        addTransceiver = () => {};
        close = () => {};
      },
    );
    const t = await start();
    t.socket().receive('ready', { self: 2 });
    await vi.advanceTimersByTimeAsync(0);
    vi.stubGlobal('fetch', (url: string) => {
      posts.push(url);
      return new Promise<Response>((resolve) => {
        release = () => resolve(new Response(null, { status: 204 }));
      });
    });
    t.socket().receive('joined', { userId: 1 });
    for (let i = 0; i < 3; i++) peers[0]!.onicecandidate!({ candidate: null });
    await vi.advanceTimersByTimeAsync(0);
    t.session.leave();
    release();
    await vi.advanceTimersByTimeAsync(0);
    expect(posts.filter((url) => url.endsWith('/signal'))).toHaveLength(1);
  });

  it('annonce aux autres l’état de la caméra et du micro', async () => {
    const posts: { url: string; body: unknown }[] = [];
    const t = await start();
    vi.stubGlobal('fetch', (url: string, init: RequestInit) => {
      posts.push({ url, body: init.body && JSON.parse(init.body as string) });
      return Promise.resolve(new Response(null, { status: 204 }));
    });
    // Aucun appareil accessible : ni image ni son.
    t.socket().receive('ready', { self: 2 });
    await vi.advanceTimersByTimeAsync(0);
    expect(posts).toEqual([{ url: '/api/calls/7/media', body: { video: false, audio: false } }]);
  });
});
