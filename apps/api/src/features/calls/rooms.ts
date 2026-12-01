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
  applyBoardOp,
  emptyBoard,
  isBlankBoard,
  MAX_CALL_PARTICIPANTS,
  type BoardError,
  type BoardOp,
  type BoardState,
  type CallParticipant,
  type CallRole,
  type ChatMessage,
  type CursorState,
  type PermissionOutcome,
  type QuizChange,
  type QuizShare,
  type RoomState,
  type SharedView,
  type ViewState,
} from '@formeo/shared';

export interface Member {
  send: (event: string, data?: unknown) => void;
  close: () => void;
}

export interface Person {
  userId: number;
  name: string;
  avatarUrl: string | null;
  role: CallRole;
  /** Écran qui se connecte : le même après une coupure, un autre après un rechargement. */
  session?: string;
}

/** Un message de la séance, et les apprenants qui y participaient quand il a été écrit. */
interface Kept {
  message: ChatMessage;
  learners: Set<number>;
}

interface Occupant extends Person {
  link: Member;
  /** Hauteur de page que son écran peut montrer. */
  frame: number | null;
  /** Image et micro, tels que son navigateur les annonce. */
  video: boolean;
  audio: boolean;
  /** Coupée : la place est tenue jusqu'à cette échéance. */
  away?: NodeJS.Timeout;
  /** Personnes entrées pendant la coupure, à qui il faudra se relier. */
  missed: Set<number>;
}

interface Room {
  id: number;
  members: Map<number, Occupant>;
  /** Apprenants en attente de l'accord du formateur. */
  waiting: Map<number, Occupant>;
  /** Déjà acceptés : une reconnexion ne redemande rien. */
  admitted: Set<number>;
  /** Écrans remplacés par un autre du même compte : ils ne reprennent pas sa place. */
  replaced: Set<string>;
  /** Mains levées, avec la leçon proposée le cas échéant. */
  requests: Map<number, CallParticipant['wants']>;
  /** Apprenant à qui le formateur a donné la main. */
  granted: number | null;
  view: SharedView | null;
  quizzes: Map<number, QuizShare>;
  /** Ardoise de la séance : effacée avec elle, jamais enregistrée. */
  board: BoardState;
  sequence: number;
  /** Discussion gardée en mémoire tant que quelqu'un est là ; jamais enregistrée. */
  history: Kept[];
  /** Apprenants passés par la séance. */
  learnersSeen: Set<number>;
  messages: number;
  /** Fin prévue de la séance quand la dernière personne a été coupée. */
  ending?: NodeJS.Timeout;
}

const rooms = new Map<number, Room>();
/** Le temps laissé à une personne coupée pour revenir sans quitter la séance. */
export const AWAY_GRACE_MS = 20_000;
/** Ensuite, si plus personne n'est là, le temps de revenir avant d'oublier la discussion. */
export const CHAT_GRACE_MS = 30_000;
const CHAT_HISTORY = 200;
/** Auteur des changements de page décidés par la salle. */
const ROOM = 0;

// ---------- règles ----------
const learners = (room: Room) => [...room.members.values()].filter((m) => m.role === 'LEARNER');
const isGroup = (room: Room) => learners(room).length >= 2;
const controls = (room: Room, member: Occupant) =>
  member.role === 'INSTRUCTOR' || !isGroup(room) || room.granted === member.userId;

const member = (roomId: number, userId: number) => rooms.get(roomId)?.members.get(userId);

export const isMember = (roomId: number, userId: number) => !!member(roomId, userId);
/** Dans la salle et joignable à l'instant. */
export const isPresent = (roomId: number, userId: number) => {
  const occupant = member(roomId, userId);
  return !!occupant && !occupant.away;
};
/** Les apprenants admis dans la séance. */
export const learnersIn = (roomId: number): number[] => {
  const room = rooms.get(roomId);
  return room ? learners(room).map((occupant) => occupant.userId) : [];
};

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
      avatarUrl: occupant.avatarUrl,
      role: occupant.role,
      video: occupant.video,
      audio: occupant.audio,
      control: controls(room, occupant),
      away: !!occupant.away,
      requesting: room.requests.has(occupant.userId),
      wants: room.requests.get(occupant.userId) ?? null,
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

/**
 * La main ne s'accorde qu'en groupe ; à deux, une main levée reste un signe, sans leçon
 * proposée puisque l'apprenant agit déjà sur la page.
 */
function settle(room: Room) {
  if (isGroup(room)) return;
  room.granted = null;
  for (const userId of room.requests.keys()) room.requests.set(userId, null);
}

// ---------- discussion ----------
/**
 * Le formateur relit tout. Un apprenant relit ce qui a été écrit depuis sa première venue, ainsi
 * que ce qui l'a été avant qu'aucun apprenant ne soit là : jamais l'échange mené avec un autre
 * avant son arrivée.
 */
const readable = (kept: Kept, viewer: Person) =>
  viewer.role === 'INSTRUCTOR' || !kept.learners.size || kept.learners.has(viewer.userId);

function forgetChat(room: Room) {
  clearTimeout(room.ending);
  room.ending = undefined;
  room.history = [];
  room.learnersSeen.clear();
}

/** Relaie un message aux personnes présentes et le garde le temps de la séance. */
export function chat(roomId: number, userId: number, text: string) {
  const room = rooms.get(roomId);
  const author = room?.members.get(userId);
  if (!room || !author) return;
  const message: ChatMessage = {
    id: ++room.messages,
    from: userId,
    name: author.name,
    role: author.role,
    text,
    sentAt: new Date().toISOString(),
  };
  room.history.push({ message, learners: new Set(room.learnersSeen) });
  room.history.splice(0, room.history.length - CHAT_HISTORY);
  broadcast(roomId, 'chat', message);
}

/** Signale aux autres personnes présentes que quelqu'un écrit, ou a cessé. Rien n'est gardé. */
export function setTyping(roomId: number, userId: number, typing: boolean) {
  const room = rooms.get(roomId);
  const author = room?.members.get(userId);
  if (!room || !author) return;
  const others = [...room.members.keys()].filter((id) => id !== userId);
  broadcast(roomId, 'typing', { from: userId, name: author.name, typing }, others);
}

/** Les formations dont la séance en cours a réuni ces deux personnes. */
export const met = (first: number, second: number): number[] =>
  [...rooms.values()]
    .filter((room) => room.admitted.has(first) && room.admitted.has(second))
    .map((room) => room.id);

export function setMedia(
  roomId: number,
  userId: number,
  media: { video: boolean; audio: boolean },
) {
  const room = rooms.get(roomId);
  const occupant = room?.members.get(userId);
  if (!room || !occupant) return;
  if (occupant.video === media.video && occupant.audio === media.audio) return;
  Object.assign(occupant, media);
  announce(room);
}

// ---------- entrées et sorties ----------
function enter(room: Room, occupant: Occupant) {
  const wasGroup = isGroup(room);
  const others = [...room.members.values()];
  room.members.set(occupant.userId, occupant);
  room.admitted.add(occupant.userId);
  if (occupant.role === 'LEARNER') room.learnersSeen.add(occupant.userId);
  // Quelqu'un revient : la séance continue.
  clearTimeout(room.ending);
  room.ending = undefined;
  if (!wasGroup && isGroup(room)) room.granted = null;
  settle(room);

  occupant.link.send('ready', { self: occupant.userId, resumed: false });
  announce(room);
  occupant.link.send('chat-history', {
    messages: room.history.filter((kept) => readable(kept, occupant)).map((kept) => kept.message),
  });
  if (room.view) occupant.link.send('view', room.view);
  if (!isBlankBoard(room.board)) occupant.link.send('board', room.board);
  for (const quiz of room.quizzes.values()) occupant.link.send('quiz', quiz);
  // Les personnes déjà là proposent la connexion à la nouvelle ; les coupées, à leur retour.
  for (const other of others) {
    if (other.away) other.missed.add(occupant.userId);
    else other.link.send('joined', { userId: occupant.userId });
  }
  announceFrame(room);
}

/** Le même écran revient après une coupure : il retrouve sa place, sans se relier à nouveau. */
function resume(room: Room, occupant: Occupant, link: Member) {
  clearTimeout(occupant.away);
  occupant.away = undefined;
  occupant.link = link;
  link.send('ready', { self: occupant.userId, resumed: true });
  announce(room);
  link.send('chat-history', {
    messages: room.history.filter((kept) => readable(kept, occupant)).map((kept) => kept.message),
  });
  if (room.view) link.send('view', room.view);
  // L'ardoise a pu changer, ou redevenir vierge, pendant la coupure.
  link.send('board', room.board);
  for (const quiz of room.quizzes.values()) link.send('quiz', quiz);
  for (const userId of occupant.missed) {
    if (room.members.has(userId)) link.send('joined', { userId });
  }
  occupant.missed.clear();
  announceFrame(room);
}

/** Canal coupé sans départ voulu : la personne reste dans la séance quelques secondes. */
function hold(room: Room, occupant: Occupant) {
  occupant.link = { send: () => {}, close: () => {} };
  occupant.away = setTimeout(() => {
    exit(room, occupant.userId, false);
    forgetIfEmpty(room);
  }, AWAY_GRACE_MS);
  announce(room);
}

function exit(room: Room, userId: number, deliberate: boolean) {
  clearTimeout(room.members.get(userId)?.away);
  room.members.delete(userId);
  room.requests.delete(userId);
  if (room.granted === userId) room.granted = null;
  settle(room);
  broadcast(room.id, 'left', { userId });
  // Plus personne : la discussion s'oublie, tout de suite après un départ voulu.
  if (!room.members.size) {
    if (deliberate) forgetChat(room);
    else {
      room.ending = setTimeout(() => {
        forgetChat(room);
        forgetIfEmpty(room);
      }, CHAT_GRACE_MS);
    }
  }
  if (!learners(room).length) {
    // La page, les tests et l'ardoise partagés appartenaient aux apprenants partis.
    room.view = null;
    room.quizzes.clear();
    if (!isBlankBoard(room.board)) {
      room.board = emptyBoard();
      broadcast(room.id, 'board', room.board);
    }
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

function forgetIfEmpty(room: Room) {
  if (room.members.size || room.waiting.size || room.ending) return;
  // Un autre objet a pu prendre la place entre-temps.
  if (rooms.get(room.id) === room) rooms.delete(room.id);
}

/**
 * Fait entrer une personne dans la salle ; renvoie la fonction de sortie, à qui l'on dit si le
 * départ est voulu ou s'il s'agit d'une coupure.
 */
export function join(roomId: number, person: Person, link: Member): (deliberate?: boolean) => void {
  const room: Room = rooms.get(roomId) ?? {
    id: roomId,
    members: new Map(),
    waiting: new Map(),
    admitted: new Set(),
    replaced: new Set(),
    requests: new Map(),
    granted: null,
    view: null,
    quizzes: new Map(),
    board: emptyBoard(),
    sequence: 0,
    history: [],
    learnersSeen: new Set(),
    // Les rangs partent de l'heure : ils restent uniques après un redémarrage.
    messages: Date.now(),
  };
  rooms.set(roomId, room);
  const { userId } = person;
  const occupant: Occupant = {
    ...person,
    link,
    frame: null,
    video: true,
    audio: true,
    missed: new Set(),
  };

  const previous = room.members.get(userId) ?? room.waiting.get(userId);
  if (previous?.session && previous.session === person.session) {
    // L'ancien canal, peut-être pas encore tombé, est remplacé sans rien annoncer.
    const old = previous.link;
    if (room.members.get(userId) === previous) resume(room, previous, link);
    else {
      previous.link = link;
      link.send('lobby');
      announce(room);
    }
    old.close();
    return leaver(room, userId, link);
  }
  // Coupé quand un autre écran a pris sa place, il l'apprend en revenant.
  if (previous && person.session && room.replaced.has(person.session)) {
    link.send('replaced');
    link.close();
    return () => {};
  }
  // Le même compte ouvert ailleurs : le dernier écran prend la place.
  if (previous) {
    if (previous.session) room.replaced.add(previous.session);
    clearTimeout(previous.away);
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

  return leaver(room, userId, link);
}

/** De quoi sortir par ce canal ; un canal déjà remplacé ne retire personne. */
const leaver =
  (room: Room, userId: number, link: Member) =>
  (deliberate = false) => {
    const present = room.members.get(userId);
    if (present?.link === link) {
      if (deliberate) exit(room, userId, true);
      else hold(room, present);
    } else if (room.waiting.get(userId)?.link === link) {
      room.waiting.delete(userId);
      announce(room);
    }
    forgetIfEmpty(room);
  };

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

/** Lève la main (apprenants) ; une nouvelle demande remplace la précédente. */
export function requestControl(
  roomId: number,
  userId: number,
  wants: CallParticipant['wants'] = null,
) {
  const room = rooms.get(roomId);
  const occupant = room?.members.get(userId);
  if (!room || occupant?.role !== 'LEARNER' || room.granted === userId) return;
  room.requests.set(userId, isGroup(room) ? wants : null);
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
  if (!room?.members.has(userId)) return false;
  if (!isGroup(room)) {
    // À deux, répondre revient à prendre note de la main levée.
    if (decision === 'revoke' || !room.requests.delete(userId)) return false;
    tell(room, userId, 'seen');
    announce(room);
    return true;
  }
  if (decision === 'grant') {
    // Une seule personne à la fois : la précédente perd la main.
    if (room.granted && room.granted !== userId) tell(room, room.granted, 'revoked');
    const wants = room.requests.get(userId);
    room.granted = userId;
    room.requests.delete(userId);
    tell(room, userId, 'granted');
    announce(room);
    // Tout le monde rejoint la leçon proposée.
    if (wants) setView(roomId, ROOM, { lessonId: wants.lessonId, top: 0, codeTabs: [] });
    return true;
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

// ---------- ardoise ----------
export const boardOf = (roomId: number): BoardState => rooms.get(roomId)?.board ?? emptyBoard();

/**
 * Applique un changement de l'ardoise et le relaie. L'auteur le reçoit aussi, dans le même ordre
 * que les autres, sauf pour ses traits : il les a déjà sous les yeux.
 */
export function changeBoard(roomId: number, userId: number, op: BoardOp): BoardError | 'ok' {
  const room = rooms.get(roomId);
  if (!room) return 'ok';
  const next = applyBoardOp(room.board, op, userId);
  if (typeof next === 'string') return next;
  room.board = next;
  const to =
    op.type === 'stroke' ? [...room.members.keys()].filter((id) => id !== userId) : undefined;
  broadcast(roomId, 'board-op', { op, from: userId }, to);
  return 'ok';
}
