/**
 * Salle de cours en direct (WebRTC). Chaque participant envoie son image et son son à chacun
 * des autres ; l'API ne relaie que la négociation, la page partagée, les droits et la
 * discussion, par un WebSocket qu'elle ne fait que nous envoyer. La
 * négociation suit le schéma « parfait » : si deux côtés proposent en même temps, le côté
 * « poli » cède.
 */
import {
  applyBoardOp,
  BOARD_ERRORS,
  emptyBoard,
  MAX_POINTS_PER_SEND,
  type BoardOp,
  type BoardState,
  type CallDecision,
  type CallInfo,
  type ChatMessage,
  type CursorState,
  type PermissionOutcome,
  type QuizChange,
  type QuizShare,
  type RoomState,
  type SharedCursor,
  type SharedView,
  type SignalMessage,
  type StudyState,
  type TypingNotice,
  type ViewState,
} from '@formeo/shared';
import { api, ApiError } from './api';
import { failure, KINDS, openDevices, type Problems } from './devices';

export type CallStatus =
  /** Connexion à la salle. */
  | 'joining'
  /** En attente de l'accord du formateur. */
  | 'lobby'
  /** Personne d'autre n'est là. */
  | 'waiting'
  | 'connecting'
  | 'connected'
  | 'replaced'
  | 'lost'
  | 'ended'
  | 'rejected'
  | 'full';

/** États dont on ne sort qu'en rejoignant à nouveau. */
export const CLOSED: CallStatus[] = ['replaced', 'lost', 'ended', 'rejected', 'full'];

export interface CallState {
  status: CallStatus;
  /** Canal vers le serveur coupé : il se rouvre seul, la vidéo établie continue. */
  offline: boolean;
  local: MediaStream;
  /** Image et son reçus, par participant. */
  streams: Record<number, MediaStream>;
  microphone: boolean;
  camera: boolean;
  sharing: boolean;
  hasMicrophone: boolean;
  hasCamera: boolean;
  /** Pourquoi un appareil manque à l'appel. */
  problems: Problems;
  notice: string | null;
  room: RoomState | null;
  /** Dernière page partagée. */
  view: SharedView | null;
  cursors: Record<number, SharedCursor>;
  /** Hauteur de page commune à tous les écrans. */
  frame: number | null;
  /** Tests partagés, par leçon. */
  quizzes: Record<number, QuizShare>;
  /** Dernier chronomètre de l'apprenant de cet appel reçu en direct. */
  study?: { data: StudyState; receivedAt: number };
  /** Augmente quand un apprenant termine une leçon. */
  progress: number;
  /** Réponse du formateur à une demande de main ; « nonce » distingue deux réponses. */
  permission?: { outcome: PermissionOutcome; nonce: number };
  /** Discussion de la séance, rendue par le serveur à qui revient. */
  chat: ChatMessage[];
  /** Les autres personnes en train d'écrire. */
  typing: { userId: number; name: string }[];
  /** Ardoise partagée. */
  board: BoardState;
  /** Dernier changement de l'ardoise refusé ; « nonce » distingue deux refus. */
  boardProblem?: { message: string; nonce: number };
  /** Augmente quand le formateur corrige une leçon. */
  content: number;
}

/** Messages gardés à l'écran. */
const CHAT_SIZE = 200;
/** Tentatives de reconnexion avant d'abandonner (environ cinq minutes). */
const RETRIES = 40;
/** Le serveur parle au moins toutes les 10 s : au-delà, le canal est mort sans le dire. */
export const SILENCE_MS = 25_000;
/** Une liaison vidéo interrompue a ce délai pour se rétablir d'elle-même. */
export const DISCONNECTED_MS = 3_000;
/** Temps laissé à une liaison vidéo pour s'établir avant de la relancer. */
export const CONNECT_MS = 12_000;
/** Relances avant de recréer la liaison. */
const RESTARTS = 2;
/** Envois d'un message de négociation avant d'y renoncer (environ 30 s). */
const SIGNAL_TRIES = 7;
/** « En train d'écrire » : répété pendant la saisie, retiré après un silence. */
export const TYPING_REPEAT_MS = 2500;
export const TYPING_IDLE_MS = 4000;
/** Sans nouvelles (signal perdu), l'indication reçue s'efface d'elle-même. */
export const TYPING_FORGET_MS = 6000;

const newKey = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

const socketUrl = (ticket: string) =>
  `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/api/calls/socket?ticket=${encodeURIComponent(ticket)}`;

/** N'envoie qu'une valeur à la fois ; seule la plus récente attend son tour. */
export function latestOnly<T>(send: (value: T) => Promise<unknown>) {
  let next: { value: T } | null = null;
  let busy = false;
  return async (value: T) => {
    next = { value };
    if (busy) return;
    busy = true;
    while (next) {
      const { value: current } = next;
      next = null;
      // Un envoi perdu est remplacé par le suivant.
      await send(current).catch(() => {});
    }
    busy = false;
  };
}

interface Peer {
  /** Cette connexion, pour que l'autre sache quand elle change. */
  key: string;
  /** Celle de l'autre, telle qu'elle s'est présentée. */
  remote?: string;
  /** Relances depuis la dernière liaison établie, et prochaine vérification. */
  tries: number;
  timer?: ReturnType<typeof setTimeout>;
  /** Les messages de négociation partent un par un, dans l'ordre. */
  outgoing: Promise<unknown>;
  connection: RTCPeerConnection;
  makingOffer: boolean;
  ignoreOffer: boolean;
  video: RTCRtpSender | null;
}

export class CallSession {
  private peers = new Map<number, Peer>();
  private self = 0;
  private socket: WebSocket | null = null;
  private retry: ReturnType<typeof setTimeout> | undefined;
  private attempts = 0;
  private screen: MediaStreamTrack | null = null;
  /** Les messages reçus sont traités un par un, dans l'ordre. */
  private incoming: Promise<unknown> = Promise.resolve();
  private closed = false;
  /** Les appareils ont été essayés : on peut compléter ceux qui manquent. */
  private opened = false;
  /** Cet écran, le même après une coupure : le serveur lui garde sa place. */
  private readonly key = newKey();
  private silence: ReturnType<typeof setTimeout> | undefined;
  private state: CallState = {
    status: 'joining',
    offline: false,
    local: new MediaStream(),
    streams: {},
    microphone: false,
    camera: false,
    sharing: false,
    hasMicrophone: false,
    hasCamera: false,
    problems: {},
    notice: null,
    room: null,
    view: null,
    cursors: {},
    frame: null,
    quizzes: {},
    progress: 0,
    chat: [],
    typing: [],
    board: emptyBoard(),
    content: 0,
  };

  constructor(
    private readonly info: CallInfo,
    private readonly onChange: (state: CallState) => void,
  ) {}

  private update(patch: Partial<CallState>) {
    if (this.closed) return;
    this.state = { ...this.state, ...patch };
    this.onChange(this.state);
  }

  async start() {
    if (!navigator.mediaDevices?.getUserMedia || typeof RTCPeerConnection === 'undefined') {
      this.update({
        status: 'lost',
        notice:
          'La visioconférence exige une connexion HTTPS (ou localhost) et un navigateur récent.',
      });
      return;
    }
    this.update({});
    const { stream: local, problems } = await openDevices();
    if (this.closed) return local.getTracks().forEach((track) => track.stop());
    const hasMicrophone = local.getAudioTracks().length > 0;
    const hasCamera = local.getVideoTracks().length > 0;
    this.update({
      local,
      hasMicrophone,
      hasCamera,
      microphone: hasMicrophone,
      camera: hasCamera,
      problems,
    });
    this.opened = true;
    local.getTracks().forEach((track) => this.watchDevice(track));
    window.addEventListener('online', this.wake);
    window.addEventListener('pagehide', this.pageLeft);
    document.addEventListener('visibilitychange', this.pageShown);
    await this.listen();
  }

  /** Le réseau revient, ou la page réapparaît : sans attendre le prochain essai. */
  private readonly wake = () => {
    if (this.closed || this.retry === undefined) return;
    clearTimeout(this.retry);
    this.retry = undefined;
    this.attempts = 0;
    void this.listen();
  };
  private readonly pageShown = () => {
    if (document.hidden) return;
    this.wake();
    void this.recoverDevices();
  };
  /** Page fermée ou rechargée : les autres le savent aussitôt. */
  private readonly pageLeft = (event: PageTransitionEvent) => {
    if (!event.persisted) this.socket?.close(1000);
  };

  /** Caméra ou micro perdus (débranchés, ou repris par le téléphone) : on les redemande. */
  private watchDevice(track: MediaStreamTrack) {
    track.onended = () => void this.recoverDevices();
  }
  private recovering = false;
  private async recoverDevices() {
    const { local } = this.state;
    const lost = local.getTracks().filter((track) => track.readyState === 'ended');
    if (this.closed || this.recovering || !lost.length || document.hidden) return;
    this.recovering = true;
    for (const old of lost) {
      const kind = old.kind as 'audio' | 'video';
      const fresh = await navigator.mediaDevices
        .getUserMedia({ [kind]: true })
        .then((stream) => stream.getTracks()[0])
        .catch(() => undefined);
      if (this.closed) fresh?.stop();
      if (this.closed) return;
      if (!fresh) {
        const [state, name] =
          kind === 'audio'
            ? [{ hasMicrophone: false, microphone: false }, 'Micro']
            : [{ hasCamera: false, camera: false }, 'Caméra'];
        this.update({ ...state, notice: `${name} indisponible : vérifiez l’appareil.` });
        continue;
      }
      fresh.enabled = kind === 'audio' ? this.state.microphone : this.state.camera;
      await this.plug(fresh, old);
    }
    this.recovering = false;
    // Un nouvel objet : les images affichées se mettent à jour.
    this.update({ local: new MediaStream(local.getTracks()) });
    void this.reportMedia();
  }

  /** Envoie une nouvelle piste aux autres, à la place de l'ancienne s'il y en avait une. */
  private async plug(track: MediaStreamTrack, old?: MediaStreamTrack) {
    const { local } = this.state;
    for (const peer of this.peers.values()) {
      if (track.kind === 'video') {
        // Pendant un partage, l'écran garde la place de la caméra.
        if (this.screen) continue;
        if (peer.video) await peer.video.replaceTrack(track);
        else peer.video = peer.connection.addTrack(track, local);
        continue;
      }
      const sender = old && peer.connection.getSenders().find((s) => s.track === old);
      if (sender) await sender.replaceTrack(track);
      else peer.connection.addTrack(track, local);
    }
    if (old) local.removeTrack(old);
    local.addTrack(track);
    this.watchDevice(track);
  }

  /** La caméra ou le micro vient d'être autorisé ou branché : le rejoindre sans raccrocher. */
  async connectDevices() {
    // Pendant la première ouverture, la réponse à la question du navigateur arrive aussi ici.
    if (this.closed || !this.opened || this.recovering) return;
    this.recovering = true;
    const { local } = this.state;
    const problems = { ...this.state.problems };
    for (const kind of KINDS) {
      if (kind === 'audio' ? this.state.hasMicrophone : this.state.hasCamera) continue;
      try {
        const [track] = (await navigator.mediaDevices.getUserMedia({ [kind]: true })).getTracks();
        if (this.closed) return track?.stop();
        if (!track) continue;
        await this.plug(
          track,
          local.getTracks().find((old) => old.kind === kind),
        );
        delete problems[kind];
        this.update(
          kind === 'audio'
            ? { hasMicrophone: true, microphone: true }
            : { hasCamera: true, camera: true },
        );
      } catch (error) {
        problems[kind] = await failure(kind, error);
      }
    }
    this.recovering = false;
    this.update({ local: new MediaStream(local.getTracks()), problems, notice: null });
    void this.reportMedia();
  }

  /** Ce que fait chaque message du serveur. */
  private handle(event: string, data: never) {
    const handlers: Record<string, (data: never) => void> = {
      ready: ({ self, resumed }: { self: number; resumed?: boolean }) => {
        this.self = self;
        this.attempts = 0;
        this.forgetTyping();
        this.typingSince = 0;
        if (resumed) {
          // Ma place m'attendait : la vidéo continue, le serveur redonne le reste.
          this.update({ offline: false, cursors: {} });
          for (const [userId, peer] of this.peers) this.watch(userId, peer, DISCONNECTED_MS);
        } else {
          this.closePeers();
          this.update({
            status: 'waiting',
            offline: false,
            view: null,
            cursors: {},
            quizzes: {},
            frame: null,
            board: emptyBoard(),
          });
        }
        void this.reportMedia();
        // Le serveur ne connaît pas encore mon écran : sans lui, pas de zone partagée.
        if (this.height) void this.sendHeight(this.height);
        this.refreshStatus();
      },
      lobby: () => {
        this.attempts = 0;
        this.update({ status: 'lobby', room: null });
      },
      room: (room: RoomState) => {
        const present = new Set(room.participants.map((p) => p.userId));
        for (const id of this.peers.keys()) if (!present.has(id)) this.closePeer(id);
        this.update({ room });
        this.refreshStatus();
      },
      // Les personnes déjà là proposent la connexion à la nouvelle.
      joined: ({ userId }: { userId: number }) => {
        this.call(userId);
        this.refreshStatus();
      },
      left: ({ userId }: { userId: number }) => {
        this.closePeer(userId);
        this.setWriting(userId, null);
        const cursors = { ...this.state.cursors };
        delete cursors[userId];
        this.update({ cursors });
        this.refreshStatus();
      },
      signal: ({ from, message }: { from: number; message: SignalMessage }) => {
        this.incoming = this.incoming.then(() => this.receive(from, message)).catch(console.warn);
      },
      view: (view: SharedView) => this.update({ view }),
      cursor: (cursor: SharedCursor) =>
        this.update({ cursors: { ...this.state.cursors, [cursor.from]: cursor } }),
      frame: ({ height }: { height: number }) => this.update({ frame: height }),
      quiz: (quiz: QuizShare) =>
        this.update({ quizzes: { ...this.state.quizzes, [quiz.lessonId]: quiz } }),
      study: ({ enrollmentId, state }: { enrollmentId: number; state: StudyState }) => {
        if (enrollmentId !== this.info.enrollmentId) return;
        this.update({ study: { data: state, receivedAt: Date.now() } });
      },
      progress: () => this.update({ progress: this.state.progress + 1 }),
      permission: ({ outcome }: { outcome: PermissionOutcome }) =>
        this.update({ permission: { outcome, nonce: Date.now() } }),
      chat: (message: ChatMessage) => {
        this.setWriting(message.from, null);
        this.addMessages([message]);
      },
      typing: ({ from, name, typing }: TypingNotice) => this.setWriting(from, typing ? name : null),
      // Ce que j'ai déjà reçu reste affiché, même si le serveur a redémarré entre-temps.
      'chat-history': ({ messages }: { messages: ChatMessage[] }) => this.addMessages(messages),
      board: (board: BoardState) => this.update({ board }),
      'board-op': ({ op, from }: { op: BoardOp; from: number }) => {
        const next = applyBoardOp(this.state.board, op, from);
        if (typeof next !== 'string') this.update({ board: next });
        // Le mien, déjà dépassé (page supprimée depuis), s'ignore ; sinon, l'écran s'est écarté.
        else if (from !== this.self) void this.reloadBoard();
      },
      content: () => this.update({ content: this.state.content + 1 }),
      refused: ({ reason }: { reason: 'rejected' | 'full' }) => this.end(reason),
      replaced: () => this.end('replaced'),
    };
    handlers[event]?.(data);
  }

  /** Réunit les messages, une fois chacun, dans l'ordre où ils ont été écrits. */
  private addMessages(messages: ChatMessage[]) {
    const all = new Map(this.state.chat.map((message) => [message.id, message]));
    for (const message of messages) all.set(message.id, message);
    this.update({ chat: [...all.values()].sort((a, b) => a.id - b.id).slice(-CHAT_SIZE) });
  }

  private forgetting = new Map<number, ReturnType<typeof setTimeout>>();

  /** Retient ou oublie qu'une personne écrit ; « name » null : elle a cessé. */
  private setWriting(userId: number, name: string | null) {
    clearTimeout(this.forgetting.get(userId));
    this.forgetting.delete(userId);
    const others = this.state.typing.filter((writer) => writer.userId !== userId);
    if (name !== null) {
      this.forgetting.set(
        userId,
        setTimeout(() => this.setWriting(userId, null), TYPING_FORGET_MS),
      );
      this.update({ typing: [...others, { userId, name }] });
    } else if (others.length !== this.state.typing.length) this.update({ typing: others });
  }

  private forgetTyping() {
    for (const timer of this.forgetting.values()) clearTimeout(timer);
    this.forgetting.clear();
    clearTimeout(this.idle);
    this.update({ typing: [] });
  }

  /** Moment du dernier « j'écris » envoyé ; 0 quand je n'écris pas. */
  private typingSince = 0;
  private idle: ReturnType<typeof setTimeout> | undefined;
  private readonly sendTyping = latestOnly<boolean>(async (typing) => {
    if (!this.closed) await this.post('/typing', { typing });
  });

  /** À chaque frappe : les autres savent que j'écris, sans un envoi par lettre. */
  typed(draft: string) {
    if (!draft.trim()) return this.stopTyping();
    const now = Date.now();
    if (now - this.typingSince >= TYPING_REPEAT_MS) {
      this.typingSince = now;
      void this.sendTyping(true);
    }
    clearTimeout(this.idle);
    this.idle = setTimeout(() => this.stopTyping(), TYPING_IDLE_MS);
  }

  stopTyping() {
    clearTimeout(this.idle);
    if (!this.typingSince) return;
    this.typingSince = 0;
    void this.sendTyping(false);
  }

  /** Ouvre le canal en direct : un ticket, puis le WebSocket. */
  private async listen() {
    let ticket: string;
    try {
      ({ ticket } = await this.post<{ ticket: string }>('/ticket', { session: this.key }));
    } catch (error) {
      // Refus net (droits, formation fermée) : inutile d'insister.
      const refused = error instanceof ApiError && error.status >= 400 && error.status < 500;
      if (this.closed) return;
      if (refused) this.end('lost');
      else this.reconnect();
      return;
    }
    if (this.closed) return;
    const socket = new WebSocket(socketUrl(ticket));
    this.socket = socket;
    this.expect(socket);
    socket.onmessage = ({ data }) => {
      if (this.socket !== socket || this.closed) return;
      this.expect(socket);
      const message = JSON.parse(data as string) as { event: string; data: never };
      this.handle(message.event, message.data);
    };
    socket.onclose = () => {
      if (this.socket === socket && !this.closed) this.reconnect();
    };
  }

  /** Attend le prochain message ; un silence trop long vaut une coupure. */
  private expect(socket: WebSocket) {
    clearTimeout(this.silence);
    this.silence = setTimeout(() => {
      if (this.socket !== socket || this.closed) return;
      this.reconnect();
      socket.close(4001);
    }, SILENCE_MS);
  }

  /** Coupure : on revient dans la salle, en espaçant les essais. La discussion reste affichée. */
  private reconnect() {
    this.socket = null;
    clearTimeout(this.silence);
    if (this.attempts >= RETRIES) return this.end('lost');
    const delay = Math.min(8000, 500 * 2 ** this.attempts++);
    this.update({ offline: true, ...(!this.linked() && { status: 'joining' }) });
    this.retry = setTimeout(() => {
      this.retry = undefined;
      void this.listen();
    }, delay);
  }

  private linked() {
    return [...this.peers.values()].some((peer) => peer.connection.connectionState === 'connected');
  }

  /** « En communication » dès qu'une connexion avec un autre participant est établie. */
  private refreshStatus() {
    if (!this.state.room) return;
    const others = this.state.room.participants.some((p) => p.userId !== this.self);
    const linked = this.linked();
    if (this.state.offline && !linked) return this.update({ status: 'joining' });
    this.update({ status: !others ? 'waiting' : linked ? 'connected' : 'connecting' });
  }

  private post<T = void>(path: string, body?: unknown, method: 'POST' | 'DELETE' = 'POST') {
    return api<T>(`/calls/${this.info.enrollmentId}${path}`, { method, body });
  }

  private send(to: number, peer: Peer, message: SignalMessage) {
    peer.outgoing = peer.outgoing
      .then(() => this.deliver(to, peer, { ...message, connection: peer.key }))
      .catch(console.warn);
  }

  /** Renvoie tant que le message n'est pas remis : le destinataire peut être coupé un instant. */
  private async deliver(to: number, peer: Peer, message: SignalMessage) {
    for (let attempt = 0; attempt < SIGNAL_TRIES; attempt++) {
      // Raccroché ou liaison remplacée entre-temps : il n'a plus de destinataire.
      if (this.closed || this.peers.get(to) !== peer) return;
      try {
        const answer = await this.post<{ delivered: boolean } | undefined>('/signal', {
          to,
          message,
        });
        if (answer?.delivered !== false) return;
      } catch (error) {
        // Plus dans la salle (départ en cours) : le message n'a plus d'objet.
        if (error instanceof ApiError && error.code === 'not_in_call') return;
        // Autre refus net : inutile d'insister.
        if (error instanceof ApiError && error.status >= 400 && error.status < 500) throw error;
      }
      await pause(Math.min(8000, 1000 * 2 ** attempt));
    }
  }

  /** Partage la page affichée. */
  readonly share = latestOnly<ViewState>(async (view) => {
    if (!this.closed) await this.post('/view', view);
  });
  readonly cursor = latestOnly<CursorState>(async (cursor) => {
    if (!this.closed) await this.post('/cursor', cursor);
  });
  /** Hauteur de mon écran, redite après chaque reconnexion. */
  private height = 0;
  private readonly sendHeight = latestOnly<number>(async (height) => {
    if (!this.closed) await this.post('/frame', { height });
  });
  frame(height: number) {
    this.height = height;
    return this.sendHeight(height);
  }

  /** Les réponses partent dans l'ordre des clics. */
  private answers: Promise<unknown> = Promise.resolve();
  quiz(change: QuizChange): Promise<unknown> {
    this.answers = this.answers.then(() => this.post('/quiz', change)).catch(console.warn);
    return this.answers;
  }
  /** À attendre avant de valider : toutes les réponses sont arrivées. */
  settled() {
    return this.answers;
  }

  /** Lève la main, en proposant au besoin une leçon. */
  requestControl(lessonId?: number) {
    return this.post('/permission', lessonId ? { lessonId } : {});
  }
  releaseControl() {
    return this.post('/permission', undefined, 'DELETE');
  }
  decide(userId: number, decision: CallDecision) {
    return this.post(`/participants/${userId}`, { decision });
  }
  chat(text: string) {
    this.stopTyping();
    return this.post('/chat', { text });
  }

  private boardProblem(message: string) {
    this.update({ boardProblem: { message, nonce: Date.now() } });
  }

  /** Changements de l'ardoise qui attendent leur envoi : ils partent un par un, dans l'ordre. */
  private changes: BoardOp[] = [];
  private inking: Promise<void> | null = null;

  /** Change l'ardoise aussitôt chez moi, puis transmet ; les points en attente sont regroupés. */
  board(op: BoardOp) {
    const next = applyBoardOp(this.state.board, op, this.self);
    if (typeof next === 'string') return this.boardProblem(BOARD_ERRORS[next]);
    this.update({ board: next });
    if (op.type === 'stroke') this.queueStroke(op);
    else {
      const last = this.changes.at(-1);
      // Pendant un défilement, seule la dernière position reste à envoyer.
      if (op.type === 'view' && last?.type === 'view' && last.pageId === op.pageId) {
        this.changes.pop();
      }
      this.changes.push(op);
    }
    this.inking ??= this.sendChanges();
  }

  private queueStroke({ pageId, stroke }: Extract<BoardOp, { type: 'stroke' }>) {
    for (let i = 0; i < stroke.points.length; i += MAX_POINTS_PER_SEND) {
      const points = stroke.points.slice(i, i + MAX_POINTS_PER_SEND);
      const last = this.changes.at(-1);
      if (
        last?.type === 'stroke' &&
        last.stroke.id === stroke.id &&
        last.stroke.points.length + points.length <= MAX_POINTS_PER_SEND
      ) {
        last.stroke.points.push(...points);
      } else this.changes.push({ type: 'stroke', pageId, stroke: { ...stroke, points } });
    }
  }

  private async sendChanges() {
    // Laisse le bloc courant se terminer : « inking » est alors renseigné.
    await null;
    while (this.changes.length && !this.closed) {
      const op = this.changes.shift()!;
      try {
        await this.post('/board', op);
      } catch (error) {
        // Refusé (main retirée, ardoise pleine) : je reprends l'ardoise des autres.
        this.changes = [];
        this.boardProblem((error as Error).message);
        await this.reloadBoard();
      }
    }
    this.inking = null;
  }

  private async reloadBoard() {
    const board = await api<BoardState>(`/calls/${this.info.enrollmentId}/board`).catch(() => null);
    if (board) this.update({ board });
  }

  /** Ouvre (ou rouvre) la liaison vers quelqu'un : c'est moi qui propose. */
  private call(userId: number, tries = 0) {
    this.closePeer(userId);
    const peer = this.createPeer(userId);
    peer.tries = tries;
    this.attachTracks(peer);
    for (const kind of ['audio', 'video'] as const) {
      if (!this.state.local.getTracks().some((track) => track.kind === kind)) {
        peer.connection.addTransceiver(kind, { direction: 'recvonly' });
      }
    }
  }

  /** Vérifie plus tard que la liaison est établie. */
  private watch(userId: number, peer: Peer, delay: number) {
    clearTimeout(peer.timer);
    peer.timer = setTimeout(() => this.heal(userId, peer), delay);
  }

  /** Liaison absente : on la relance, puis un seul des deux côtés la recrée. */
  private heal(userId: number, peer: Peer) {
    if (this.closed || this.peers.get(userId) !== peer) return;
    if (peer.connection.connectionState === 'connected') return;
    const other = this.state.room?.participants.find((p) => p.userId === userId);
    // Sans serveur ou sans destinataire, relancer ne servirait à rien.
    if (this.state.offline || other?.away) return this.watch(userId, peer, CONNECT_MS);
    peer.tries++;
    const relayed = this.info.iceServers.some((server) =>
      [server.urls].flat().some((url) => url.startsWith('turn')),
    );
    if (peer.tries > RESTARTS && !relayed) {
      this.update({
        notice:
          'La liaison directe ne s’établit pas : ce réseau la bloque sans doute. Un relais TURN est alors nécessaire.',
      });
    }
    if (peer.tries > RESTARTS && this.self < userId) return this.call(userId, 1);
    peer.connection.restartIce();
    this.watch(userId, peer, CONNECT_MS);
  }

  private createPeer(userId: number): Peer {
    const connection = new RTCPeerConnection({ iceServers: this.info.iceServers });
    const peer: Peer = {
      key: newKey(),
      tries: 0,
      outgoing: Promise.resolve(),
      connection,
      makingOffer: false,
      ignoreOffer: false,
      video: null,
    };
    this.peers.set(userId, peer);
    this.watch(userId, peer, CONNECT_MS);
    const current = () => this.peers.get(userId) === peer;
    connection.onnegotiationneeded = async () => {
      try {
        peer.makingOffer = true;
        await connection.setLocalDescription();
        if (current()) {
          this.send(userId, peer, { description: connection.localDescription!.toJSON() });
        }
      } catch (error) {
        console.warn(error);
      } finally {
        peer.makingOffer = false;
      }
    };
    connection.onicecandidate = ({ candidate }) => {
      if (current()) {
        this.send(userId, peer, { candidate: candidate?.toJSON() ?? null } as SignalMessage);
      }
    };
    connection.ontrack = ({ track }) => {
      if (!current()) return;
      const others = (this.state.streams[userId]?.getTracks() ?? []).filter(
        (t) => t.kind !== track.kind,
      );
      this.update({
        streams: { ...this.state.streams, [userId]: new MediaStream([...others, track]) },
      });
    };
    connection.onconnectionstatechange = () => {
      if (!current()) return;
      if (connection.connectionState === 'connected') {
        clearTimeout(peer.timer);
        peer.tries = 0;
        this.update({ notice: null });
      }
      if (connection.connectionState === 'disconnected') {
        this.watch(userId, peer, DISCONNECTED_MS);
      }
      if (connection.connectionState === 'failed') {
        this.update({ notice: 'Liaison vidéo interrompue : nouvelle tentative…' });
        this.heal(userId, peer);
      }
      this.refreshStatus();
    };
    return peer;
  }

  private attachTracks(peer: Peer) {
    const { local } = this.state;
    for (const track of local.getTracks()) {
      const outgoing = track.kind === 'video' && this.screen ? this.screen : track;
      const sender = peer.connection.addTrack(outgoing, local);
      if (track.kind === 'video') peer.video = sender;
    }
    if (this.screen && !peer.video) peer.video = peer.connection.addTrack(this.screen, local);
  }

  private async receive(from: number, message: SignalMessage) {
    let peer = this.peers.get(from);
    let fresh = false;
    const { connection: theirs, ...content } = message;
    if (peer && theirs && peer.remote && theirs !== peer.remote) {
      // L'autre a refait sa liaison : une offre la remplace chez moi ; le reste est périmé.
      if (!('description' in content) || content.description.type !== 'offer') return;
      this.closePeer(from);
      peer = undefined;
    }
    if (!peer) {
      if (!('description' in message)) return;
      peer = this.createPeer(from);
      fresh = true;
    }
    const { connection } = peer;
    if ('description' in message) {
      const offer = message.description.type === 'offer';
      const collision = offer && (peer.makingOffer || connection.signalingState !== 'stable');
      // Entre deux participants, le plus récent compte (identifiant le plus grand) cède.
      const polite = this.self > from;
      peer.ignoreOffer = !polite && collision;
      if (peer.ignoreOffer) return;
      peer.remote = theirs;
      await connection.setRemoteDescription(message.description);
      if (offer) {
        if (fresh) this.attachTracks(peer);
        await connection.setLocalDescription();
        this.send(from, peer, { description: connection.localDescription!.toJSON() });
      }
    } else {
      try {
        await connection.addIceCandidate(message.candidate ?? undefined);
      } catch (error) {
        if (!peer.ignoreOffer) throw error;
      }
    }
  }

  private closePeer(userId: number) {
    clearTimeout(this.peers.get(userId)?.timer);
    this.peers.get(userId)?.connection.close();
    this.peers.delete(userId);
    if (!this.state.streams[userId]) return;
    const streams = { ...this.state.streams };
    delete streams[userId];
    this.update({ streams });
  }

  private closePeers() {
    for (const id of [...this.peers.keys()]) this.closePeer(id);
  }

  /** Dit aux autres si mon image et mon micro sont ouverts. */
  private readonly media = latestOnly<{ video: boolean; audio: boolean }>(async (media) => {
    if (!this.closed) await this.post('/media', media);
  });
  private reportMedia() {
    const { sharing, hasCamera, camera, hasMicrophone, microphone } = this.state;
    return this.media({
      video: sharing || (hasCamera && camera),
      audio: hasMicrophone && microphone,
    });
  }

  toggleMicrophone() {
    const microphone = !this.state.microphone;
    this.state.local.getAudioTracks().forEach((track) => (track.enabled = microphone));
    this.update({ microphone });
    void this.reportMedia();
  }

  toggleCamera() {
    const camera = !this.state.camera;
    this.state.local.getVideoTracks().forEach((track) => (track.enabled = camera));
    this.update({ camera });
    void this.reportMedia();
  }

  async toggleScreen() {
    if (this.screen) return this.stopSharing();
    let screen: MediaStreamTrack | undefined;
    try {
      [screen] = (await navigator.mediaDevices.getDisplayMedia({ video: true })).getVideoTracks();
    } catch {
      return; // Partage annulé.
    }
    if (!screen) return;
    if (this.closed) return screen.stop();
    this.screen = screen;
    screen.onended = () => void this.stopSharing();
    for (const peer of this.peers.values()) {
      if (peer.video) await peer.video.replaceTrack(screen);
      else peer.video = peer.connection.addTrack(screen, this.state.local);
    }
    this.update({ sharing: true });
    void this.reportMedia();
  }

  private async stopSharing() {
    this.screen?.stop();
    this.screen = null;
    const camera = this.state.local.getVideoTracks()[0] ?? null;
    for (const peer of this.peers.values()) await peer.video?.replaceTrack(camera);
    this.update({ sharing: false });
    void this.reportMedia();
  }

  private release() {
    clearTimeout(this.retry);
    this.forgetTyping();
    clearTimeout(this.silence);
    window.removeEventListener('online', this.wake);
    window.removeEventListener('pagehide', this.pageLeft);
    document.removeEventListener('visibilitychange', this.pageShown);
    // 1000 : départ voulu, la discussion s'efface aussitôt chez les autres.
    this.socket?.close(1000);
    this.socket = null;
    for (const peer of this.peers.values()) {
      clearTimeout(peer.timer);
      peer.connection.close();
    }
    this.peers.clear();
    this.screen?.stop();
    this.state.local.getTracks().forEach((track) => track.stop());
  }

  private end(status: CallStatus) {
    this.release();
    // La discussion disparaît avec la séance.
    this.update({ status, offline: false, room: null, streams: {}, chat: [], typing: [] });
    this.closed = true;
  }

  leave() {
    if (!this.closed) this.end('ended');
  }
}
