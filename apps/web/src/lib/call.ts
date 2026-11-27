/**
 * Salle de cours en direct (WebRTC). Chaque participant envoie son image et son son à chacun
 * des autres ; l'API ne relaie que la négociation, la page partagée et les droits. La
 * négociation suit le schéma « parfait » : si deux côtés proposent en même temps, le côté
 * « poli » cède.
 */
import type {
  CallDecision,
  CallInfo,
  CursorState,
  PermissionOutcome,
  QuizChange,
  QuizShare,
  RoomState,
  SharedCursor,
  SharedView,
  SignalMessage,
  StudyState,
  ViewState,
} from '@formeo/shared';
import { api } from './api';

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
  local: MediaStream;
  /** Image et son reçus, par participant. */
  streams: Record<number, MediaStream>;
  microphone: boolean;
  camera: boolean;
  sharing: boolean;
  hasMicrophone: boolean;
  hasCamera: boolean;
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
}

/** Caméra et micro si possible ; sinon l'un des deux ; sinon simple spectateur. */
async function openDevices(): Promise<MediaStream> {
  for (const constraints of [{ audio: true, video: true }, { audio: true }, { video: true }]) {
    try {
      return await navigator.mediaDevices.getUserMedia(constraints);
    } catch {
      // Appareil absent ou refusé : on essaie la combinaison suivante.
    }
  }
  return new MediaStream();
}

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
  connection: RTCPeerConnection;
  makingOffer: boolean;
  ignoreOffer: boolean;
  video: RTCRtpSender | null;
}

export class CallSession {
  private peers = new Map<number, Peer>();
  private self = 0;
  private events: EventSource | null = null;
  private screen: MediaStreamTrack | null = null;
  /** Les messages sont traités et envoyés un par un, dans l'ordre. */
  private incoming: Promise<unknown> = Promise.resolve();
  private outgoing: Promise<unknown> = Promise.resolve();
  private closed = false;
  private state: CallState = {
    status: 'joining',
    local: new MediaStream(),
    streams: {},
    microphone: false,
    camera: false,
    sharing: false,
    hasMicrophone: false,
    hasCamera: false,
    notice: null,
    room: null,
    view: null,
    cursors: {},
    frame: null,
    quizzes: {},
    progress: 0,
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
    const local = await openDevices();
    if (this.closed) return local.getTracks().forEach((track) => track.stop());
    const hasMicrophone = local.getAudioTracks().length > 0;
    const hasCamera = local.getVideoTracks().length > 0;
    this.update({
      local,
      hasMicrophone,
      hasCamera,
      microphone: hasMicrophone,
      camera: hasCamera,
      notice:
        hasMicrophone && hasCamera
          ? null
          : `${hasCamera ? 'Micro indisponible' : hasMicrophone ? 'Caméra indisponible' : 'Caméra et micro indisponibles'} : vérifiez les autorisations du navigateur.`,
    });
    this.listen();
  }

  private listen() {
    const events = new EventSource(`/api/calls/${this.info.enrollmentId}/events`);
    this.events = events;
    const on = <T>(name: string, handle: (data: T) => void) =>
      events.addEventListener(name, (event) =>
        handle(JSON.parse((event as MessageEvent<string>).data) as T),
      );

    on<{ self: number }>('ready', ({ self }) => {
      this.self = self;
      this.closePeers();
      this.update({ status: 'waiting', view: null, cursors: {}, quizzes: {}, frame: null });
    });
    on('lobby', () => this.update({ status: 'lobby', room: null }));
    on<RoomState>('room', (room) => {
      const present = new Set(room.participants.map((p) => p.userId));
      for (const id of this.peers.keys()) if (!present.has(id)) this.closePeer(id);
      this.update({ room });
      this.refreshStatus();
    });
    // Les personnes déjà là proposent la connexion à la nouvelle.
    on<{ userId: number }>('joined', ({ userId }) => {
      this.closePeer(userId);
      const peer = this.createPeer(userId);
      this.attachTracks(peer);
      for (const kind of ['audio', 'video'] as const) {
        if (!this.state.local.getTracks().some((track) => track.kind === kind)) {
          peer.connection.addTransceiver(kind, { direction: 'recvonly' });
        }
      }
      this.refreshStatus();
    });
    on<{ userId: number }>('left', ({ userId }) => {
      this.closePeer(userId);
      const cursors = { ...this.state.cursors };
      delete cursors[userId];
      this.update({ cursors });
      this.refreshStatus();
    });
    on<{ from: number; message: SignalMessage }>('signal', ({ from, message }) => {
      this.incoming = this.incoming.then(() => this.receive(from, message)).catch(console.warn);
    });
    on<SharedView>('view', (view) => this.update({ view }));
    on<SharedCursor>('cursor', (cursor) =>
      this.update({ cursors: { ...this.state.cursors, [cursor.from]: cursor } }),
    );
    on<{ height: number }>('frame', ({ height }) => this.update({ frame: height }));
    on<QuizShare>('quiz', (quiz) =>
      this.update({ quizzes: { ...this.state.quizzes, [quiz.lessonId]: quiz } }),
    );
    on<{ enrollmentId: number; state: StudyState }>('study', ({ enrollmentId, state }) => {
      if (enrollmentId !== this.info.enrollmentId) return;
      this.update({ study: { data: state, receivedAt: Date.now() } });
    });
    on('progress', () => this.update({ progress: this.state.progress + 1 }));
    on<{ outcome: PermissionOutcome }>('permission', ({ outcome }) =>
      this.update({ permission: { outcome, nonce: Date.now() } }),
    );
    on<{ reason: 'rejected' | 'full' }>('refused', ({ reason }) => this.end(reason));
    on('replaced', () => this.end('replaced'));
    events.onerror = () => {
      // Fermé par le serveur : inutile d'insister. Sinon le navigateur se reconnecte seul.
      if (events.readyState === EventSource.CLOSED) this.end('lost');
      else this.update({ status: 'joining' });
    };
  }

  /** « En communication » dès qu'une connexion avec un autre participant est établie. */
  private refreshStatus() {
    if (!this.state.room) return;
    const others = this.state.room.participants.some((p) => p.userId !== this.self);
    const linked = [...this.peers.values()].some(
      (peer) => peer.connection.connectionState === 'connected',
    );
    this.update({ status: !others ? 'waiting' : linked ? 'connected' : 'connecting' });
  }

  private post(path: string, body?: unknown, method: 'POST' | 'DELETE' = 'POST') {
    return api(`/calls/${this.info.enrollmentId}${path}`, { method, body });
  }

  private send(to: number, message: SignalMessage) {
    this.outgoing = this.outgoing
      .then(() => this.post('/signal', { to, message }))
      .catch(console.warn);
  }

  /** Partage la page affichée. */
  readonly share = latestOnly<ViewState>(async (view) => {
    if (!this.closed) await this.post('/view', view);
  });
  readonly cursor = latestOnly<CursorState>(async (cursor) => {
    if (!this.closed) await this.post('/cursor', cursor);
  });
  readonly frame = latestOnly<number>(async (height) => {
    if (!this.closed) await this.post('/frame', { height });
  });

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

  requestControl() {
    return this.post('/permission');
  }
  releaseControl() {
    return this.post('/permission', undefined, 'DELETE');
  }
  decide(userId: number, decision: CallDecision) {
    return this.post(`/participants/${userId}`, { decision });
  }

  private createPeer(userId: number): Peer {
    const connection = new RTCPeerConnection({ iceServers: this.info.iceServers });
    const peer: Peer = { connection, makingOffer: false, ignoreOffer: false, video: null };
    this.peers.set(userId, peer);
    const current = () => this.peers.get(userId) === peer;
    connection.onnegotiationneeded = async () => {
      try {
        peer.makingOffer = true;
        await connection.setLocalDescription();
        if (current()) this.send(userId, { description: connection.localDescription!.toJSON() });
      } catch (error) {
        console.warn(error);
      } finally {
        peer.makingOffer = false;
      }
    };
    connection.onicecandidate = ({ candidate }) => {
      if (current()) {
        this.send(userId, { candidate: candidate?.toJSON() ?? null } as SignalMessage);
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
      if (connection.connectionState === 'connected') this.update({ notice: null });
      if (connection.connectionState === 'failed') {
        this.update({
          notice: 'Connexion directe impossible pour l’instant : nouvelle tentative…',
        });
        connection.restartIce();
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
      await connection.setRemoteDescription(message.description);
      if (offer) {
        if (fresh) this.attachTracks(peer);
        await connection.setLocalDescription();
        this.send(from, { description: connection.localDescription!.toJSON() });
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

  toggleMicrophone() {
    const microphone = !this.state.microphone;
    this.state.local.getAudioTracks().forEach((track) => (track.enabled = microphone));
    this.update({ microphone });
  }

  toggleCamera() {
    const camera = !this.state.camera;
    this.state.local.getVideoTracks().forEach((track) => (track.enabled = camera));
    this.update({ camera });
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
  }

  private async stopSharing() {
    this.screen?.stop();
    this.screen = null;
    const camera = this.state.local.getVideoTracks()[0] ?? null;
    for (const peer of this.peers.values()) await peer.video?.replaceTrack(camera);
    this.update({ sharing: false });
  }

  private release() {
    this.events?.close();
    for (const peer of this.peers.values()) peer.connection.close();
    this.peers.clear();
    this.screen?.stop();
    this.state.local.getTracks().forEach((track) => track.stop());
  }

  private end(status: CallStatus) {
    this.release();
    this.update({ status, room: null, streams: {} });
    this.closed = true;
  }

  leave() {
    if (!this.closed) this.end('ended');
  }
}
