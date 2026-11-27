/**
 * Salles de cours en direct, une par formation, en mémoire. Le serveur relaie la négociation
 * vidéo (l'image et le son passent directement entre les navigateurs), tient la page
 * partagée et décide qui peut la manipuler :
 *
 * - tant qu'il n'y a qu'un apprenant, lui et son formateur la partagent librement ;
 * - à partir de deux apprenants, le formateur mène et accorde la main à un seul à la fois.
 *
 * Avec plusieurs instances de l'API, il faudrait un relais partagé (Redis, par exemple).
 */
import {
  MAX_CALL_PARTICIPANTS,
  type CallRole,
  type CursorState,
  type PermissionOutcome,
  type QuizChange,
  type QuizShare,
  type RoomState,
  type SharedView,
  type ViewState,
} from '@formeo/shared';
import type { Response } from 'express';

export interface Member {
  send: (event: string, data?: unknown) => void;
  close: () => void;
}

export interface Person {
  userId: number;
  name: string;
  role: CallRole;
}

interface Occupant extends Person {
  link: Member;
  /** Hauteur de page que son écran peut montrer. */
  frame: number | null;
}

interface Room {
  id: number;
  members: Map<number, Occupant>;
  /** Apprenants en attente de l'accord du formateur. */
  waiting: Map<number, Occupant>;
  /** Déjà acceptés : une reconnexion ne redemande rien. */
  admitted: Set<number>;
  requests: Set<number>;
  /** Apprenant à qui le formateur a donné la main. */
  granted: number | null;
  view: SharedView | null;
  quizzes: Map<number, QuizShare>;
  sequence: number;
}

const rooms = new Map<number, Room>();
const HEARTBEAT_MS = 25_000;

/** Ouvre un flux « Server-Sent Events » sur la réponse. */
export function openStream(res: Response): Member {
  res.status(200).set({
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    'X-Accel-Buffering': 'no',
  });
  res.flushHeaders();
  const ping = setInterval(() => res.write(': ping\n\n'), HEARTBEAT_MS);
  res.on('close', () => clearInterval(ping));
  return {
    send: (event, data = {}) => {
      if (!res.writableEnded) res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    },
    close: () => res.end(),
  };
}

// ---------- règles ----------
const learners = (room: Room) => [...room.members.values()].filter((m) => m.role === 'LEARNER');
const isGroup = (room: Room) => learners(room).length >= 2;
const controls = (room: Room, member: Occupant) =>
  member.role === 'INSTRUCTOR' || !isGroup(room) || room.granted === member.userId;

const member = (roomId: number, userId: number) => rooms.get(roomId)?.members.get(userId);

export const isMember = (roomId: number, userId: number) => !!member(roomId, userId);

export function canControl(roomId: number, userId: number): boolean {
  const room = rooms.get(roomId);
  const occupant = room?.members.get(userId);
  return !!room && !!occupant && controls(room, occupant);
}

// ---------- diffusion ----------
/** Envoie un évènement aux personnes présentes, ou à certaines d'entre elles. */
export function broadcast(roomId: number, event: string, data?: unknown, only?: number[]) {
  for (const [userId, occupant] of rooms.get(roomId)?.members ?? []) {
    if (!only || only.includes(userId)) occupant.link.send(event, data);
  }
}

function stateFor(room: Room, viewer: Occupant): RoomState {
  return {
    self: viewer.userId,
    group: isGroup(room),
    participants: [...room.members.values()].map((occupant) => ({
      userId: occupant.userId,
      name: occupant.name,
      role: occupant.role,
      control: controls(room, occupant),
      requesting: room.requests.has(occupant.userId),
    })),
    waiting:
      viewer.role === 'INSTRUCTOR'
        ? [...room.waiting.values()].map(({ userId, name }) => ({ userId, name }))
        : [],
  };
}

function announce(room: Room) {
  for (const occupant of room.members.values()) {
    occupant.link.send('room', stateFor(room, occupant));
  }
}

/** La plus petite hauteur visible : chacun montre exactement le même passage. */
function announceFrame(room: Room) {
  const heights = [...room.members.values()].flatMap((m) => (m.frame ? [m.frame] : []));
  if (heights.length) broadcast(room.id, 'frame', { height: Math.min(...heights) });
}

/** La main et les demandes n'ont de sens qu'en groupe. */
function settle(room: Room) {
  if (isGroup(room)) return;
  room.granted = null;
  room.requests.clear();
}

// ---------- entrées et sorties ----------
function enter(room: Room, occupant: Occupant) {
  const wasGroup = isGroup(room);
  const others = [...room.members.values()];
  room.members.set(occupant.userId, occupant);
  room.admitted.add(occupant.userId);
  if (!wasGroup && isGroup(room)) room.granted = null;
  settle(room);

  occupant.link.send('ready', { self: occupant.userId });
  announce(room);
  if (room.view) occupant.link.send('view', room.view);
  for (const quiz of room.quizzes.values()) occupant.link.send('quiz', quiz);
  // Les personnes déjà là proposent la connexion à la nouvelle.
  for (const other of others) other.link.send('joined', { userId: occupant.userId });
  announceFrame(room);
}

function exit(room: Room, userId: number) {
  room.members.delete(userId);
  room.requests.delete(userId);
  if (room.granted === userId) room.granted = null;
  settle(room);
  broadcast(room.id, 'left', { userId });
  if (!learners(room).length) {
    // La page et les tests partagés appartenaient aux apprenants partis.
    room.view = null;
    room.quizzes.clear();
    const [next] = room.waiting.values();
    if (next) {
      room.waiting.delete(next.userId);
      enter(room, next);
      return;
    }
  }
  announce(room);
  announceFrame(room);
}

const forgetIfEmpty = (room: Room) => {
  if (!room.members.size && !room.waiting.size) rooms.delete(room.id);
};

/** Fait entrer une personne dans la salle ; renvoie la fonction de sortie. */
export function join(roomId: number, person: Person, link: Member): () => void {
  const room: Room = rooms.get(roomId) ?? {
    id: roomId,
    members: new Map(),
    waiting: new Map(),
    admitted: new Set(),
    requests: new Set(),
    granted: null,
    view: null,
    quizzes: new Map(),
    sequence: 0,
  };
  rooms.set(roomId, room);
  const { userId } = person;
  const occupant: Occupant = { ...person, link, frame: null };

  // Le même compte ouvert ailleurs : le dernier écran prend la place.
  const previous = room.members.get(userId) ?? room.waiting.get(userId);
  if (previous) {
    previous.link.send('replaced');
    previous.link.close();
    room.waiting.delete(userId);
    if (room.members.delete(userId)) broadcast(roomId, 'left', { userId });
  }

  // Un nouvel apprenant ne rejoint pas la séance d'un autre sans l'accord du formateur.
  const needsAdmission =
    person.role === 'LEARNER' &&
    !room.admitted.has(userId) &&
    learners(room).some((other) => other.userId !== userId);
  if (needsAdmission) {
    room.waiting.set(userId, occupant);
    link.send('lobby');
    announce(room);
  } else if (room.members.size >= MAX_CALL_PARTICIPANTS) {
    link.send('refused', { reason: 'full' });
    link.close();
  } else {
    enter(room, occupant);
  }

  return () => {
    if (room.members.get(userId)?.link === link) exit(room, userId);
    else if (room.waiting.get(userId)?.link === link) {
      room.waiting.delete(userId);
      announce(room);
    }
    forgetIfEmpty(room);
  };
}

// ---------- décisions du formateur et demandes ----------
/** Faux quand la décision ne concerne plus personne. */
export function admit(roomId: number, userId: number): 'ok' | 'gone' | 'full' {
  const room = rooms.get(roomId);
  const occupant = room?.waiting.get(userId);
  if (!room || !occupant) return 'gone';
  if (room.members.size >= MAX_CALL_PARTICIPANTS) return 'full';
  room.waiting.delete(userId);
  enter(room, occupant);
  return 'ok';
}

export function reject(roomId: number, userId: number): boolean {
  const room = rooms.get(roomId);
  const occupant = room?.waiting.get(userId);
  if (!room || !occupant) return false;
  room.waiting.delete(userId);
  occupant.link.send('refused', { reason: 'rejected' });
  occupant.link.close();
  announce(room);
  return true;
}

export function requestControl(roomId: number, userId: number) {
  const room = rooms.get(roomId);
  const occupant = room?.members.get(userId);
  if (!room || !occupant || controls(room, occupant)) return;
  room.requests.add(userId);
  announce(room);
}

/** Annule sa demande, ou rend la main. */
export function releaseControl(roomId: number, userId: number) {
  const room = rooms.get(roomId);
  if (!room) return;
  room.requests.delete(userId);
  if (room.granted === userId) room.granted = null;
  announce(room);
}

const tell = (room: Room, userId: number, outcome: PermissionOutcome) =>
  room.members.get(userId)?.link.send('permission', { outcome });

export function decide(
  roomId: number,
  userId: number,
  decision: 'grant' | 'refuse' | 'revoke',
): boolean {
  const room = rooms.get(roomId);
  if (!room?.members.has(userId) || !isGroup(room)) return false;
  if (decision === 'grant') {
    // Une seule personne à la fois : la précédente perd la main.
    if (room.granted && room.granted !== userId) tell(room, room.granted, 'revoked');
    room.granted = userId;
    room.requests.delete(userId);
    tell(room, userId, 'granted');
  } else if (decision === 'refuse') {
    if (!room.requests.delete(userId)) return false;
    tell(room, userId, 'refused');
  } else {
    if (room.granted !== userId) return false;
    room.granted = null;
    tell(room, userId, 'revoked');
  }
  announce(room);
  return true;
}

// ---------- page et tests partagés ----------
/** Retient la page partagée ; tout le monde la reçoit, auteur compris, dans le même ordre. */
export function setView(roomId: number, userId: number, view: ViewState) {
  const room = rooms.get(roomId);
  if (!room) return;
  room.view = { ...view, from: userId, seq: ++room.sequence };
  broadcast(roomId, 'view', room.view);
}

export function setCursor(roomId: number, userId: number, cursor: CursorState) {
  const others = [...(rooms.get(roomId)?.members.keys() ?? [])].filter((id) => id !== userId);
  broadcast(roomId, 'cursor', { ...cursor, from: userId }, others);
}

export function setFrame(roomId: number, userId: number, height: number) {
  const room = rooms.get(roomId);
  const occupant = room?.members.get(userId);
  if (!room || !occupant) return;
  occupant.frame = height;
  announceFrame(room);
}

export function shareQuiz(roomId: number, quiz: QuizShare) {
  const room = rooms.get(roomId);
  if (!room) return;
  room.quizzes.set(quiz.lessonId, quiz);
  broadcast(roomId, 'quiz', quiz);
}

/** Coche une réponse (ou les remplace toutes) : la correction affichée est effacée. */
export function changeQuiz(roomId: number, change: QuizChange) {
  const room = rooms.get(roomId);
  if (!room) return;
  const { lessonId } = change;
  const answers =
    'answers' in change
      ? change.answers
      : {
          ...room.quizzes.get(lessonId)?.answers,
          [String(change.questionId)]: change.choiceId,
        };
  shareQuiz(roomId, { lessonId, answers, result: null });
}
