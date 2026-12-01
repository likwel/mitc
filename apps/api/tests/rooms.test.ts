import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as rooms from '../src/features/calls/rooms.js';

/** Un participant factice : retient la discussion qu'on lui montre. */
function enter(roomId: number, userId: number, role: 'LEARNER' | 'INSTRUCTOR') {
  const read: string[] = [];
  const leave = rooms.join(
    roomId,
    { userId, name: `Personne ${userId}`, avatarUrl: null, role },
    {
      send: (event, data) => {
        const payload = data as { messages?: { text: string }[]; text?: string };
        if (event === 'chat-history') {
          read.splice(0, read.length, ...payload.messages!.map((m) => m.text));
        }
        if (event === 'chat') read.push(payload.text!);
      },
      close: () => {},
    },
  );
  return { leave, read };
}

let room = 1000;
beforeEach(() => {
  vi.useFakeTimers();
  room += 1;
});
afterEach(() => vi.useRealTimers());

const TEACHER = 1;
const [FIRST, SECOND] = [2, 3];

describe('discussion de la séance', () => {
  it('reste tant qu’une personne est là, et se retrouve en revenant', () => {
    const teacher = enter(room, TEACHER, 'INSTRUCTOR');
    const learner = enter(room, FIRST, 'LEARNER');
    rooms.chat(room, FIRST, 'Bonjour');
    learner.leave(true);
    // Le formateur garde l'échange, et écrit pendant l'absence.
    rooms.chat(room, TEACHER, 'Je vous attends');
    vi.advanceTimersByTime(rooms.CHAT_GRACE_MS * 10);
    const back = enter(room, FIRST, 'LEARNER');
    expect(back.read).toEqual(['Bonjour', 'Je vous attends']);
    back.leave(true);
    teacher.leave(true);
  });

  it('se retrouve aussi quand c’est le formateur qui revient', () => {
    const teacher = enter(room, TEACHER, 'INSTRUCTOR');
    const learner = enter(room, FIRST, 'LEARNER');
    rooms.chat(room, TEACHER, 'Un instant');
    teacher.leave(true);
    expect(enter(room, TEACHER, 'INSTRUCTOR').read).toEqual(['Un instant']);
    learner.leave(true);
  });

  it('montre à l’apprenant qui arrive ce que le formateur a écrit en l’attendant', () => {
    enter(room, TEACHER, 'INSTRUCTOR');
    rooms.chat(room, TEACHER, 'La séance commence');
    expect(enter(room, FIRST, 'LEARNER').read).toEqual(['La séance commence']);
  });

  it('ne montre pas à un autre apprenant un échange antérieur à son arrivée', () => {
    enter(room, TEACHER, 'INSTRUCTOR');
    rooms.chat(room, TEACHER, 'Avant tout le monde');
    const first = enter(room, FIRST, 'LEARNER');
    rooms.chat(room, FIRST, 'Confidence');
    first.leave(true);
    const second = enter(room, SECOND, 'LEARNER');
    expect(second.read).toEqual(['Avant tout le monde']);
    rooms.chat(room, TEACHER, 'Bienvenue');
    second.leave(true);
    // Il retrouve la suite ; la première personne, tout.
    expect(enter(room, SECOND, 'LEARNER').read).toEqual(['Avant tout le monde', 'Bienvenue']);
    expect(enter(room, FIRST, 'LEARNER').read).toContain('Confidence');
  });

  it('s’oublie dès que tout le monde est parti', () => {
    const teacher = enter(room, TEACHER, 'INSTRUCTOR');
    const learner = enter(room, FIRST, 'LEARNER');
    rooms.chat(room, FIRST, 'Au revoir');
    learner.leave(true);
    teacher.leave(true);
    expect(enter(room, FIRST, 'LEARNER').read).toEqual([]);
  });

  it('survit à une coupure de la dernière personne, quelques secondes', () => {
    const teacher = enter(room, TEACHER, 'INSTRUCTOR');
    rooms.chat(room, TEACHER, 'Toujours là');
    teacher.leave();
    vi.advanceTimersByTime(rooms.CHAT_GRACE_MS - 1);
    const back = enter(room, TEACHER, 'INSTRUCTOR');
    expect(back.read).toEqual(['Toujours là']);
    back.leave();
    vi.advanceTimersByTime(rooms.AWAY_GRACE_MS + rooms.CHAT_GRACE_MS);
    expect(enter(room, TEACHER, 'INSTRUCTOR').read).toEqual([]);
  });
});

/** Un participant qui retient tout ce qu'il reçoit ; « session » désigne son écran. */
function screen(roomId: number, userId: number, session: string, role = 'LEARNER' as const) {
  const events: { event: string; data: unknown }[] = [];
  const leave = rooms.join(
    roomId,
    { userId, name: `Personne ${userId}`, avatarUrl: null, role, session },
    { send: (event, data) => events.push({ event, data }), close: () => {} },
  );
  const named = (name: string) => events.filter((e) => e.event === name).map((e) => e.data);
  const present = () =>
    (named('room').at(-1) as { participants: { userId: number; away: boolean }[] }).participants;
  return { leave, events, named, present };
}
const teach = (roomId: number, session = 'prof') =>
  screen(roomId, TEACHER, session, 'INSTRUCTOR' as 'LEARNER');

describe('coupure d’un participant', () => {
  it('garde sa place : les autres ne rompent pas leur connexion', () => {
    const teacher = teach(room);
    const learner = screen(room, FIRST, 'telephone');
    learner.leave();
    expect(teacher.named('left')).toEqual([]);
    expect(teacher.present().find((p) => p.userId === FIRST)?.away).toBe(true);
    expect(rooms.isPresent(room, FIRST)).toBe(false);
    expect(rooms.isMember(room, FIRST)).toBe(true);

    rooms.chat(room, TEACHER, 'Toujours là ?');
    rooms.changeBoard(room, TEACHER, { type: 'open', open: true });
    const back = screen(room, FIRST, 'telephone');
    // Le même écran reprend : ni départ ni nouvelle arrivée pour les autres.
    expect(back.named('ready')).toEqual([{ self: FIRST, resumed: true }]);
    expect(teacher.named('joined')).toEqual([{ userId: FIRST }]);
    expect(teacher.named('left')).toEqual([]);
    expect(teacher.present().find((p) => p.userId === FIRST)?.away).toBe(false);
    expect(back.named('chat-history')).toMatchObject([{ messages: [{ text: 'Toujours là ?' }] }]);
    expect(back.named('board')).toMatchObject([{ open: true }]);
    // L'ancien canal, fermé tardivement, ne retire personne.
    learner.leave();
    vi.advanceTimersByTime(rooms.AWAY_GRACE_MS * 2);
    expect(rooms.isPresent(room, FIRST)).toBe(true);
  });

  it('retire la personne qui ne revient pas', () => {
    const teacher = teach(room);
    screen(room, FIRST, 'telephone').leave();
    vi.advanceTimersByTime(rooms.AWAY_GRACE_MS - 1);
    expect(rooms.isMember(room, FIRST)).toBe(true);
    vi.advanceTimersByTime(1);
    expect(rooms.isMember(room, FIRST)).toBe(false);
    expect(teacher.named('left')).toEqual([{ userId: FIRST }]);
  });

  it('traite une page rechargée comme une nouvelle arrivée', () => {
    const teacher = teach(room);
    screen(room, FIRST, 'avant').leave();
    const reloaded = screen(room, FIRST, 'apres');
    expect(reloaded.named('ready')).toEqual([{ self: FIRST, resumed: false }]);
    expect(teacher.named('left')).toEqual([{ userId: FIRST }]);
    expect(teacher.named('joined')).toHaveLength(2);
  });

  it('ne rend pas la place à un écran remplacé qui revient d’une coupure', () => {
    teach(room);
    screen(room, FIRST, 'telephone').leave();
    // La personne poursuit sur son ordinateur ; le téléphone retrouve ensuite le réseau.
    const computer = screen(room, FIRST, 'ordinateur');
    const phone = screen(room, FIRST, 'telephone');
    expect(phone.events.map((e) => e.event)).toEqual(['replaced']);
    expect(computer.named('replaced')).toEqual([]);
    expect(rooms.isPresent(room, FIRST)).toBe(true);
  });

  it('annonce au retour les personnes arrivées entre-temps', () => {
    teach(room);
    const learner = screen(room, FIRST, 'telephone');
    const teacherCut = teach(room);
    teacherCut.leave();
    learner.leave();
    const teacher = teach(room);
    teacher.leave();
    // L'apprenant revient (rechargé) pendant que le formateur est coupé.
    screen(room, FIRST, 'autre');
    expect(teach(room).named('joined')).toEqual([{ userId: FIRST }]);
  });
});
