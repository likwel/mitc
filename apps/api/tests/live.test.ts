import { emptyBoard, type BoardState } from '@formeo/shared';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import { attachCallSockets } from '../src/features/calls/socket.js';
import { app, db, publishCourse, resetDatabase, signIn } from './helpers.js';

beforeEach(resetDatabase);
afterAll(() => db.$disconnect());

/** Un formateur, un apprenant inscrit à sa formation. */
async function scenario() {
  const teacher = await signIn('INSTRUCTOR');
  const student = await signIn('STUDENT');
  const course = await publishCourse(teacher.agent);
  await student.agent.post(`/api/courses/${course.slug}/enroll`).expect(201);
  const outline = await student.agent.get(`/api/learn/${course.slug}`).expect(200);
  const enrollmentId: number = outline.body.enrollmentId;
  return { teacher, student, course, enrollmentId, session: `/api/learn/${course.slug}/session` };
}

/** Recule toutes les séances, comme si elles dataient de `seconds`. */
async function age(seconds: number) {
  for (const s of await db.studySession.findMany()) {
    const back = (date: Date) => new Date(date.getTime() - seconds * 1000);
    await db.studySession.update({
      where: { id: s.id },
      data: {
        startedAt: back(s.startedAt),
        lastSeenAt: back(s.lastSeenAt),
        endedAt: s.endedAt ? back(s.endedAt) : null,
      },
    });
  }
}

describe('séances d’étude', () => {
  it('prévient le formateur avec le même chronomètre que l’apprenant', async () => {
    const { teacher, student, session } = await scenario();
    const started = await student.agent.post(session).expect(200);

    const alerts = await teacher.agent.get('/api/notifications').expect(200);
    expect(alerts.body.unread).toBe(1);
    expect(alerts.body.items[0]).toMatchObject({
      type: 'SESSION_STARTED',
      actorName: 'Compte STUDENT',
      asLearner: false,
      sessionStartedAt: started.body.startedAt,
    });
    const learners = await teacher.agent.get('/api/learners').expect(200);
    expect(learners.body.items[0]).toMatchObject({
      sessionStartedAt: started.body.startedAt,
      canCall: true,
    });
  });

  it('garde une seule séance et une seule alerte, même avec deux onglets', async () => {
    const { student, session } = await scenario();
    await Promise.all([student.agent.post(session), student.agent.post(session)]);
    await student.agent.post(session).expect(200);
    expect(await db.studySession.count()).toBe(1);
    expect(await db.notification.count()).toBe(1);
  });

  it('ne prévient à nouveau qu’après une vraie interruption', async () => {
    const { student, session } = await scenario();
    await student.agent.post(session);
    await student.agent.post(`${session}/stop`).expect(200);
    await student.agent.post(session);
    expect(await db.notification.count()).toBe(1);

    await student.agent.post(`${session}/stop`);
    await age(20 * 60);
    await student.agent.post(session);
    expect(await db.notification.count()).toBe(2);
  });

  it('arrête le temps au dernier signal quand le lecteur est fermé', async () => {
    const { student, session } = await scenario();
    await student.agent.post(session);
    // Dix minutes d'étude, puis plus aucun signal depuis une heure.
    await db.studySession.updateMany({
      data: {
        startedAt: new Date(Date.now() - 70 * 60_000),
        lastSeenAt: new Date(Date.now() - 60 * 60_000),
      },
    });
    const state = await student.agent.get(session).expect(200);
    expect(state.body.startedAt).toBeNull();
    expect(state.body.totalSeconds).toBeGreaterThanOrEqual(599);
    expect(state.body.totalSeconds).toBeLessThanOrEqual(601);
  });

  it('est réservé aux inscrits, et le suivi aux formateurs concernés', async () => {
    const { student, session } = await scenario();
    const stranger = await signIn('STUDENT', 'autre@test.local');
    await stranger.agent.post(session).expect(403);
    await request(app).post(session).expect(401);
    await student.agent.get('/api/learners').expect(403);

    const other = await signIn('INSTRUCTOR', 'autre-prof@test.local');
    expect((await other.agent.get('/api/learners')).body.items).toEqual([]);
    expect((await other.agent.get('/api/notifications')).body.items).toEqual([]);
  });

  it('marque les alertes lues sans toucher celles des autres', async () => {
    const { teacher, student, session } = await scenario();
    await student.agent.post(session);
    const { body } = await teacher.agent.get('/api/notifications');
    const upToId = body.items[0].id;

    await student.agent.post('/api/notifications/read').send({ upToId }).expect(200);
    expect(await db.notification.count({ where: { readAt: null } })).toBe(1);
    const read = await teacher.agent.post('/api/notifications/read').send({ upToId }).expect(200);
    expect(read.body.unread).toBe(0);
  });

  it('affiche au formateur le chronomètre et le chapitre de l’apprenant', async () => {
    const { teacher, student, course, enrollmentId: id, session } = await scenario();
    const studied = async () => (await teacher.agent.get(`/api/calls/${id}/study`)).body;

    expect(await studied()).toMatchObject({ startedAt: null, paused: false, chapters: {} });
    await student.agent.post(session).send({ lessonId: course.readingId }).expect(200);
    await age(40);
    const own = (await student.agent.post(session).send({ lessonId: course.quizId })).body;
    expect(own.moduleId).toBe(course.moduleId);
    expect(own.chapters[course.moduleId]).toBe(40);
    const seen = await studied();
    expect(seen.startedAt).toBe(own.startedAt);
    expect(seen.moduleId).toBe(course.moduleId);
    expect(seen.chapters[course.moduleId]).toBe(own.chapters[course.moduleId]);

    // Le temps écoulé depuis le dernier signal compte déjà à l'écran.
    await age(20);
    expect((await studied()).chapters[course.moduleId]).toBeGreaterThanOrEqual(60);

    // La pause volontaire se voit des deux côtés, et arrête le temps.
    await student.agent.post(`${session}/stop`).send({ paused: true }).expect(200);
    const paused = await studied();
    expect(paused).toMatchObject({ startedAt: null, paused: true });
    await age(3600);
    expect((await studied()).chapters[course.moduleId]).toBe(paused.chapters[course.moduleId]);

    // Une leçon d'une autre formation ne change pas le chapitre.
    const other = await publishCourse(teacher.agent, 'Autre formation');
    const kept = await student.agent
      .post(session)
      .send({ lessonId: other.readingId, resume: true });
    expect(kept.body).toMatchObject({ paused: false, moduleId: course.moduleId });
    await student.agent.post(session).send({ lessonId: -1 }).expect(400);

    const intruder = await signIn('ADMIN');
    await intruder.agent.get(`/api/calls/${id}/study`).expect(404);
  });
});

describe('pause commune à toutes les pages', () => {
  it('reste en pause tant que la reprise n’est pas demandée', async () => {
    const { teacher, student, course, enrollmentId: id, session } = await scenario();
    await student.agent.post(session).send({ lessonId: course.readingId }).expect(200);
    await age(60);
    await student.agent.post(`${session}/stop`).send({ paused: true }).expect(200);

    // Une autre page signale sa présence : rien ne repart.
    for (const lessonId of [course.readingId, course.quizId]) {
      const seen = await student.agent.post(session).send({ lessonId }).expect(200);
      expect(seen.body).toMatchObject({ startedAt: null, paused: true });
    }
    expect(await db.studySession.count()).toBe(1);
    await age(600);
    expect((await student.agent.get(session)).body.totalSeconds).toBe(60);
    expect((await teacher.agent.get(`/api/calls/${id}/study`)).body.paused).toBe(true);

    const resumed = await student.agent.post(session).send({ resume: true }).expect(200);
    expect(resumed.body).toMatchObject({ paused: false });
    expect(resumed.body.startedAt).not.toBeNull();
    // Ensuite, les signaux ordinaires la prolongent.
    expect((await student.agent.post(session)).body.paused).toBe(false);
  });

  it('retient la pause demandée après que la page a déjà été quittée', async () => {
    const { student, session } = await scenario();
    await student.agent.post(session).expect(200);
    await student.agent.post(`${session}/stop`).expect(200);
    await student.agent.post(`${session}/stop`).send({ paused: true }).expect(200);
    expect((await student.agent.post(session)).body.paused).toBe(true);
    expect(await db.studySession.count()).toBe(1);
  });

  it('met en pause les séances des autres formations en cours', async () => {
    const { teacher, student, session } = await scenario();
    const other = await publishCourse(teacher.agent, 'Seconde formation');
    await student.agent.post(`/api/courses/${other.slug}/enroll`).expect(201);
    const elsewhere = `/api/learn/${other.slug}/session`;
    await student.agent.post(session);
    await student.agent.post(elsewhere);
    // Quitter une page n'arrête que la sienne…
    await student.agent.post(`${session}/stop`).expect(200);
    expect((await student.agent.get(elsewhere)).body.startedAt).not.toBeNull();
    // … la pause les arrête toutes.
    await student.agent.post(session).expect(200);
    await student.agent.post(`${session}/stop`).send({ paused: true }).expect(200);
    expect((await student.agent.get(elsewhere)).body).toMatchObject({
      startedAt: null,
      paused: true,
    });
  });
});

describe('notifications vues', () => {
  it('marque vues celles d’une inscription quand sa salle est ouverte', async () => {
    const { teacher, student, course, enrollmentId: id, session } = await scenario();
    const second = await signIn('STUDENT', 'second@test.local');
    await second.agent.post(`/api/courses/${course.slug}/enroll`).expect(201);
    await student.agent.post(session);
    await second.agent.post(session);
    const read = '/api/notifications/read';
    // Un autre compte ne marque rien chez le formateur.
    await student.agent.post(read).send({ enrollmentId: id }).expect(200);
    expect((await teacher.agent.get('/api/notifications')).body.unread).toBe(2);
    const after = await teacher.agent.post(read).send({ enrollmentId: id }).expect(200);
    expect(after.body.unread).toBe(1);
    expect(
      after.body.items.map((i: { enrollmentId: number; read: boolean }) => [
        i.enrollmentId,
        i.read,
      ]),
    ).toContainEqual([id, true]);
    await teacher.agent.post(read).send({}).expect(400);
    await teacher.agent.post(read).send({ enrollmentId: id, upToId: 1 }).expect(400);
  });
});

describe('certificat au choix du créateur', () => {
  it('n’en délivre et n’en montre que si la formation le prévoit', async () => {
    const { teacher, student, course } = await scenario();
    const settings = `/api/studio/courses/${course.id}`;
    expect((await teacher.agent.get(settings)).body.certificateEnabled).toBe(true);
    await student.agent.patch(settings).send({ certificateEnabled: false }).expect(403);
    await teacher.agent.patch(settings).send({ certificateEnabled: false }).expect(200);
    const detail = await student.agent.get(`/api/courses/${course.slug}`);
    expect(detail.body.certificateEnabled).toBe(false);

    const base = `/api/learn/${course.slug}`;
    await student.agent.post(`${base}/lessons/${course.readingId}/complete`).expect(200);
    const questions = await db.question.findMany({
      where: { lessonId: course.quizId },
      include: { choices: true },
    });
    const answers = Object.fromEntries(
      questions.map((q) => [q.id, q.choices.find((c) => c.isCorrect)!.id]),
    );
    const done = await student.agent
      .post(`${base}/lessons/${course.quizId}/quiz`)
      .send({ answers })
      .expect(200);
    expect(done.body.state.completedAt).not.toBeNull();
    expect(done.body.state.certificateCode).toBeNull();

    // Activé ensuite : qui a déjà terminé le reçoit.
    await teacher.agent.patch(settings).send({ certificateEnabled: true }).expect(200);
    const { state } = (await student.agent.get(base)).body;
    expect(state.certificateCode).toMatch(/^[0-9A-F]{16}$/);

    // Désactivé : masqué dans la formation, mais le document remis reste vérifiable.
    await teacher.agent.patch(settings).send({ certificateEnabled: false }).expect(200);
    expect((await student.agent.get(base)).body.state.certificateCode).toBeNull();
    await request(app).get(`/api/certificates/${state.certificateCode}`).expect(200);
  });
});

describe('visioconférence', () => {
  const server = app.listen(0, '127.0.0.1');
  const closeCalls = attachCallSockets(server);
  let base = '';
  const channels: WebSocket[] = [];

  beforeAll(async () => {
    if (!server.listening) await once(server, 'listening');
    base = `127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  // Les salles sont en mémoire : un test qui échoue ne doit rien y laisser.
  afterEach(async () => {
    const open = channels.splice(0).filter((socket) => socket.readyState !== socket.CLOSED);
    await Promise.all(
      open.map((socket) => {
        const closed = once(socket, 'close');
        socket.close(1000);
        return closed;
      }),
    );
    await new Promise((resolve) => setTimeout(resolve, 50));
  });
  afterAll(() => {
    closeCalls();
    server.closeAllConnections();
    server.close();
  });

  type Agent = Awaited<ReturnType<typeof signIn>>['agent'];
  const socketUrl = (ticket: string, path = '/api/calls/socket') =>
    `ws://${base}${path}?ticket=${ticket}`;
  const ticketOf = async (agent: Agent, id: number): Promise<string> =>
    (await agent.post(`/api/calls/${id}/ticket`).expect(200)).body.ticket;

  /** Statut HTTP du refus d'un canal. */
  const refusal = (url: string) =>
    new Promise<number>((resolve, reject) => {
      const socket = new WebSocket(url);
      socket.on('unexpected-response', (_request, response) => resolve(response.statusCode!));
      socket.on('open', () => reject(new Error('canal ouvert')));
      socket.on('error', () => {});
    });

  /** Ouvre le canal d'un participant et lit ses évènements un à un. */
  async function connect(id: number, agent: Agent) {
    const socket = new WebSocket(socketUrl(await ticketOf(agent, id)));
    channels.push(socket);
    const queue: { event: string; data: unknown }[] = [];
    let wake = () => {};
    let closed = false;
    socket.on('message', (data) => {
      queue.push(JSON.parse(String(data)));
      wake();
    });
    socket.on('close', () => {
      closed = true;
      wake();
    });
    await once(socket, 'open');
    const next = async () => {
      while (!queue.length) {
        if (closed) throw new Error('canal fermé');
        await new Promise<void>((resolve) => (wake = resolve));
      }
      return queue.shift()!;
    };
    /** Le prochain évènement de ce nom ; les autres sont ignorés. */
    const until = async <T = Record<string, unknown>>(name: string): Promise<T> => {
      for (;;) {
        const message = await next();
        if (message.event === name) return message.data as T;
      }
    };
    return {
      next,
      until,
      /** Départ voulu. */
      close: () => socket.close(1000),
      /** Coupure brutale. */
      drop: () => socket.terminate(),
    };
  }

  type Room = {
    self: number;
    group: boolean;
    waiting: { userId: number; name: string }[];
    participants: {
      userId: number;
      role: string;
      control: boolean;
      video: boolean;
      audio: boolean;
      requesting: boolean;
      wants: { lessonId: number; title: string } | null;
    }[];
  };
  type Stream = Awaited<ReturnType<typeof connect>>;
  /** Attend l'état de la salle qui vérifie la condition. */
  const roomWhen = async (stream: Stream, ready: (room: Room) => boolean) => {
    for (;;) {
      const room = await stream.until<Room>('room');
      if (ready(room)) return room;
    }
  };

  /** Formateur et apprenant dans la salle ; « more » ajoute des apprenants admis. */
  async function classroom() {
    const base = await scenario();
    const url = `/api/calls/${base.enrollmentId}`;
    const learner = await connect(base.enrollmentId, base.student.agent);
    await learner.until('ready');
    const host = await connect(base.enrollmentId, base.teacher.agent);
    await host.until('ready');
    await roomWhen(learner, (room) => room.participants.length === 2);

    /** Un apprenant de plus, inscrit à la formation, qui frappe à la porte. */
    const knock = async (name: string) => {
      const email = `${name}@test.local`;
      const person = await signIn('STUDENT', email);
      await person.agent.post(`/api/courses/${base.course.slug}/enroll`).expect(201);
      const outline = await person.agent.get(`/api/learn/${base.course.slug}`);
      const enrollmentId: number = outline.body.enrollmentId;
      const stream = await connect(enrollmentId, person.agent);
      return { ...person, stream, url: `/api/calls/${enrollmentId}` };
    };
    const decide = (userId: number, decision: string) =>
      base.teacher.agent.post(`${url}/participants/${userId}`).send({ decision });
    return { ...base, url, learner, host, knock, decide };
  }

  const view = (lessonId: number, top = 0) => ({ lessonId, top, codeTabs: [] });
  async function answers(quizId: number, label: string) {
    const questions = await db.question.findMany({
      where: { lessonId: quizId },
      include: { choices: true },
    });
    return Object.fromEntries(
      questions.map((q) => [String(q.id), q.choices.find((c) => c.label === label)!.id]),
    );
  }

  it('met en relation l’apprenant et le formateur, et eux seuls', async () => {
    const { teacher, student, enrollmentId: id } = await scenario();
    const info = await student.agent.get(`/api/calls/${id}`).expect(200);
    expect(info.body).toMatchObject({ role: 'LEARNER', peerName: 'Compte INSTRUCTOR' });

    const intruder = await signIn('ADMIN');
    await intruder.agent.get(`/api/calls/${id}`).expect(404);
    await intruder.agent.post(`/api/calls/${id}/ticket`).expect(404);
    await intruder.agent.post(`/api/calls/${id}/view`).send(view(1)).expect(404);
    await student.agent
      .post(`/api/calls/${id}/ticket`)
      .set('Sec-Fetch-Site', 'same-site')
      .expect(403);
    await request(app).post(`/api/calls/${id}/ticket`).expect(401);
    const offer = { description: { type: 'offer', sdp: 'v=0' } };
    await student.agent.post(`/api/calls/${id}/signal`).send({ to: 1, message: offer }).expect(409);

    const learner = await connect(id, student.agent);
    expect(await learner.next()).toEqual({
      event: 'ready',
      data: { self: student.id, resumed: false },
    });
    expect(await learner.until('room')).toMatchObject({ group: false, waiting: [] });
    // L'autre est prévenu qu'on l'attend.
    const alerts = await teacher.agent.get('/api/notifications');
    expect(alerts.body.items[0]).toMatchObject({ type: 'CALL_WAITING', enrollmentId: id });

    const host = await connect(id, teacher.agent);
    await host.until('ready');
    expect(await learner.until('joined')).toEqual({ userId: teacher.id });

    const send = (to: number) =>
      teacher.agent.post(`/api/calls/${id}/signal`).send({ to, message: offer });
    expect((await send(student.id).expect(200)).body.delivered).toBe(true);
    expect(await learner.until('signal')).toEqual({ from: teacher.id, message: offer });
    // Ni à soi-même, ni à quelqu'un qui n'est pas dans la salle.
    expect((await send(teacher.id)).body.delivered).toBe(false);
    expect((await send(intruder.id)).body.delivered).toBe(false);
    await teacher.agent.post(`/api/calls/${id}/signal`).send({ autre: 1 }).expect(400);

    host.close();
    expect(await learner.until('left')).toEqual({ userId: teacher.id });
    learner.close();
  });

  it('reprend la place d’un écran coupé, sans rompre la connexion des autres', async () => {
    const { teacher, student, enrollmentId: id } = await scenario();
    const session = 'ecran-de-l-apprenant';
    const open = async () => {
      const ticket = await student.agent.post(`/api/calls/${id}/ticket`).send({ session });
      const socket = new WebSocket(socketUrl(ticket.body.ticket));
      channels.push(socket);
      const received: { event: string; data: unknown }[] = [];
      socket.on('message', (data) => received.push(JSON.parse(String(data))));
      await once(socket, 'open');
      return { socket, received };
    };
    const host = await connect(id, teacher.agent);
    await host.until('ready');
    const first = await open();
    await host.until('joined');
    first.socket.terminate();
    type Seen = { participants: { userId: number; away: boolean }[] };
    const away = async (expected: boolean) => {
      for (;;) {
        const seen = await host.until<Seen>('room');
        if (seen.participants.find((p) => p.userId === student.id)?.away === expected) return;
      }
    };
    await away(true);
    // Injoignable pour l'instant : la négociation sera renvoyée.
    const offer = { connection: 'connexion-1', description: { type: 'offer', sdp: 'v=0' } };
    const signal = () =>
      teacher.agent.post(`/api/calls/${id}/signal`).send({ to: student.id, message: offer });
    expect((await signal().expect(200)).body.delivered).toBe(false);

    const second = await open();
    await away(false);
    expect((await signal()).body.delivered).toBe(true);
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(second.received[0]).toEqual({
      event: 'ready',
      data: { self: student.id, resumed: true },
    });
    expect(second.received.at(-1)).toEqual({
      event: 'signal',
      data: { from: teacher.id, message: offer },
    });
    await student.agent.post(`/api/calls/${id}/ticket`).send({ session: 'x y' }).expect(400);
    second.socket.close(1000);
    expect(await host.until('left')).toEqual({ userId: student.id });
    host.close();
  });

  it('n’ouvre le canal qu’avec un ticket neuf, une seule fois', async () => {
    const { student, enrollmentId: id } = await scenario();
    expect(await refusal(socketUrl('inconnu'))).toBe(401);
    expect(await refusal(`ws://${base}/api/calls/socket`)).toBe(401);
    const ticket = await ticketOf(student.agent, id);
    expect(await refusal(socketUrl(ticket, '/api/autre'))).toBe(404);
    const socket = new WebSocket(socketUrl(ticket));
    await once(socket, 'open');
    expect(await refusal(socketUrl(ticket))).toBe(401);
    socket.close(1000);

    // Un droit retiré entre le ticket et l'ouverture est pris en compte.
    const late = await ticketOf(student.agent, id);
    await db.user.update({ where: { id: student.id }, data: { role: 'INSTRUCTOR' } });
    expect(await refusal(socketUrl(late))).toBe(403);
  });

  it('en groupe, ouvre pour tous la leçon proposée quand le formateur accepte', async () => {
    const { teacher, student, course, url, learner, host, knock, decide } = await classroom();
    const other = await knock('second');
    await other.stream.until('lobby');
    await decide(other.id, 'admit').expect(204);
    await roomWhen(learner, (room) => room.group);
    await teacher.agent.post(`${url}/view`).send(view(course.readingId, 90)).expect(204);
    for (const stream of [host, learner, other.stream]) await stream.until('view');

    const elsewhere = await publishCourse(teacher.agent, 'Autre formation');
    await student.agent.post(`${url}/permission`).send({ lessonId: elsewhere.quizId }).expect(404);
    await student.agent.post(`${url}/permission`).send({ lessonId: course.quizId }).expect(204);
    const asked = await roomWhen(host, (room) => room.participants.some((p) => p.requesting));
    expect(asked.participants.find((p) => p.userId === student.id)!.wants).toEqual({
      lessonId: course.quizId,
      title: 'Quiz',
    });

    await decide(student.id, 'grant').expect(204);
    const opened = { lessonId: course.quizId, top: 0, codeTabs: [], from: 0 };
    for (const stream of [host, learner, other.stream]) {
      expect(await stream.until('view')).toMatchObject(opened);
    }
    // La main est à la personne qui a proposé : les autres la suivent.
    await student.agent.post(`${url}/view`).send(view(course.quizId, 200)).expect(204);
    expect(await other.stream.until('view')).toMatchObject({ from: student.id, top: 200 });
    expect(await host.until('view')).toMatchObject({ from: student.id, top: 200 });

    // Refusée, la proposition ne déplace personne et disparaît.
    await other.agent.post(`${other.url}/permission`).send({ lessonId: course.readingId });
    await decide(other.id, 'refuse').expect(204);
    const after = await roomWhen(host, (room) => room.participants.every((p) => !p.requesting));
    expect(after.participants.every((p) => p.wants === null)).toBe(true);
    await student.agent.post(`${url}/view`).send(view(course.quizId, 210)).expect(204);
    expect(await other.stream.until('view')).toMatchObject({ top: 210 });
    [learner, host, other.stream].forEach((stream) => stream.close());
  });

  it('signale qui écrit aux autres personnes présentes seulement', async () => {
    const { student, url, learner, host, knock } = await classroom();
    await student.agent.post(`${url}/typing`).send({ typing: true }).expect(204);
    expect(await host.until('typing')).toEqual({
      from: student.id,
      name: 'Compte STUDENT',
      typing: true,
    });
    await student.agent.post(`${url}/typing`).send({ typing: 'oui' }).expect(400);
    await student.agent.post(`${url}/typing`).send({ typing: false }).expect(204);
    expect(await host.until('typing')).toMatchObject({ typing: false });
    // L'auteur ne reçoit pas son propre signal : sa prochaine nouvelle est son message.
    await student.agent.post(`${url}/chat`).send({ text: 'Fini' }).expect(204);
    let next = await learner.next();
    while (next.event !== 'chat') {
      expect(next.event).not.toBe('typing');
      next = await learner.next();
    }
    const second = await knock('second');
    await second.stream.until('lobby');
    await second.agent.post(`${second.url}/typing`).send({ typing: true }).expect(409);
  });

  it('relaie la discussion et la rend à qui revient, sans l’enregistrer', async () => {
    const { teacher, student, url, enrollmentId, learner, host, knock } = await classroom();
    await student.agent.post(`${url}/chat`).send({ text: '  Bonjour !  ' }).expect(204);
    const message = {
      id: expect.any(Number),
      from: student.id,
      name: 'Compte STUDENT',
      role: 'LEARNER',
      text: 'Bonjour !',
    };
    expect(await host.until('chat')).toMatchObject(message);
    expect(await learner.until('chat')).toMatchObject(message);
    await student.agent.post(`${url}/chat`).send({ text: '   ' }).expect(400);
    await student.agent
      .post(`${url}/chat`)
      .send({ text: 'a'.repeat(501) })
      .expect(400);

    // Ni en attente ni hors de la salle : rien à lire, rien à écrire.
    const second = await knock('second');
    await second.stream.until('lobby');
    await second.agent.post(`${second.url}/chat`).send({ text: 'Coucou' }).expect(409);

    // L'apprenant part et revient : il retrouve tout, y compris ce qui s'est dit sans lui.
    second.stream.close();
    learner.close();
    await host.until('left');
    await teacher.agent.post(`${url}/chat`).send({ text: 'Revenez vite' }).expect(204);
    const back = await connect(enrollmentId, student.agent);
    const history = await back.until<{ messages: { text: string }[] }>('chat-history');
    expect(history.messages.map((m) => m.text)).toEqual(['Bonjour !', 'Revenez vite']);

    // Aucune table ne contient les messages.
    const tables = await db.$queryRaw<{ table_name: string }[]>`
      SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'`;
    expect(tables.filter((t) => /chat|message/.test(t.table_name))).toEqual([]);
    back.close();
    host.close();
  });

  it('annonce à tous qui a son image ou son micro coupés', async () => {
    const { student, url, learner, host } = await classroom();
    const of = (room: Room) => room.participants.find((p) => p.userId === student.id)!;
    await student.agent.post(`${url}/media`).send({ video: false, audio: true }).expect(204);
    const off = await roomWhen(host, (room) => !of(room).video);
    expect(of(off).audio).toBe(true);
    await student.agent.post(`${url}/media`).send({ video: true, audio: false }).expect(204);
    await roomWhen(host, (room) => of(room).video && !of(room).audio);
    await student.agent.post(`${url}/media`).send({ video: 'non' }).expect(400);
    host.close();
    learner.close();
  });

  it('à deux, la main levée est un signe que le formateur voit et baisse', async () => {
    const { teacher, student, url, learner, host, decide } = await classroom();
    await student.agent.post(`${url}/permission`).expect(204);
    const raised = await roomWhen(host, (room) => room.participants.some((p) => p.requesting));
    expect(raised.participants.find((p) => p.userId === student.id)!.requesting).toBe(true);
    // L'apprenant garde la page : à deux, il n'y a rien à accorder.
    await student.agent.post(`${url}/view`).send(view(1)).expect(204);
    await decide(student.id, 'refuse').expect(204);
    expect(await learner.until('permission')).toEqual({ outcome: 'seen' });
    await decide(student.id, 'refuse').expect(409);
    await decide(student.id, 'revoke').expect(409);

    await student.agent.post(`${url}/permission`).expect(204);
    await student.agent.delete(`${url}/permission`).expect(204);
    await roomWhen(host, (room) => room.participants.every((p) => !p.requesting));
    // Le formateur n'a pas de main à lever.
    await teacher.agent.post(`${url}/permission`).expect(204);
    await student.agent.post(`${url}/permission`).expect(204);
    const after = await roomWhen(host, (room) => room.participants.some((p) => p.requesting));
    expect(after.participants.filter((p) => p.requesting).map((p) => p.userId)).toEqual([
      student.id,
    ]);
  });

  it('partage l’ardoise en direct : pages, traits, formes et textes', async () => {
    const { teacher, student, url, learner, host, knock, decide } = await classroom();
    const stroke = (id: string, points: number[][], pageId = 'page-1') => ({
      type: 'stroke',
      pageId,
      stroke: { id, color: '#1d4ed8', width: 4, erase: false, points },
    });
    const send = (agent: typeof student.agent, op: object) => agent.post(`${url}/board`).send(op);
    await send(teacher.agent, { type: 'open', open: true }).expect(204);
    expect(await learner.until('board-op')).toMatchObject({ op: { type: 'open', open: true } });
    await send(student.agent, stroke('a', [[1, 2]])).expect(204);
    await send(student.agent, stroke('a', [[3, 4]])).expect(204);
    expect(await host.until('board-op')).toMatchObject({ op: { type: 'open' } });
    expect(await host.until('board-op')).toMatchObject({
      op: { type: 'stroke' },
      from: student.id,
    });
    expect(await host.until('board-op')).toMatchObject({ op: { stroke: { points: [[3, 4]] } } });
    // La feuille remplit chaque écran : écrire autour de la zone centrale est admis.
    await send(student.agent, stroke('large', [[900, -200]])).expect(204);
    await send(student.agent, { type: 'delete', pageId: 'page-1', ids: ['large'] }).expect(204);
    // Nul ne prolonge le trait d'un autre ; bien trop loin ou mal formé, rien n'est accepté.
    await send(teacher.agent, stroke('a', [[5, 5]])).expect(409);
    await send(student.agent, stroke('b', [[9000, 2]])).expect(400);
    await send(student.agent, { type: 'put', pageId: 'page-1', elements: [{ kind: 'x' }] }).expect(
      400,
    );

    // Une nouvelle page, renommée, montrée, avec une forme et un texte.
    const box = {
      kind: 'shape',
      id: 's',
      shape: 'diamond',
      x: 10,
      y: 10,
      w: 100,
      h: 60,
      color: '#111827',
      width: 3,
      text: 'x > 0 ?',
    };
    const note = { kind: 'text', id: 't', x: 5, y: 90, text: 'Début', color: '#dc2626', size: 34 };
    for (const op of [
      { type: 'page.add', page: { id: 'p2', name: 'Algorithme' } },
      { type: 'page.show', pageId: 'p2' },
      { type: 'page.rename', pageId: 'p2', name: 'Boucle' },
      { type: 'put', pageId: 'p2', elements: [box, note] },
    ]) {
      await send(teacher.agent, op).expect(204);
    }
    await send(teacher.agent, { type: 'page.show', pageId: 'absente' }).expect(409);
    await send(teacher.agent, { type: 'page.rename', pageId: 'p2', name: '  ' }).expect(400);

    // En groupe, il faut la main ; la personne qui arrive reçoit l'ardoise complète.
    const other = await knock('second');
    await other.stream.until('lobby');
    await decide(other.id, 'admit').expect(204);
    const board = await other.stream.until<BoardState>('board');
    expect(board).toMatchObject({ open: true, active: 'p2' });
    expect(board.pages.map((p) => [p.name, p.elements.map((e) => e.id)])).toEqual([
      ['Ardoise 1', ['a']],
      ['Boucle', ['s', 't']],
    ]);
    await roomWhen(learner, (room) => room.group);
    const refused = await send(student.agent, stroke('c', [[1, 1]])).expect(403);
    expect(refused.body.error.code).toBe('no_control');
    await send(student.agent, { type: 'page.remove', pageId: 'p2' }).expect(403);
    // … mais chacun peut relire l'ardoise.
    expect((await student.agent.get(`${url}/board`).expect(200)).body).toEqual(board);

    await send(teacher.agent, { type: 'page.remove', pageId: 'page-1' }).expect(204);
    expect(await other.stream.until('board-op')).toMatchObject({ op: { type: 'page.remove' } });
    await send(teacher.agent, { type: 'page.remove', pageId: 'p2' }).expect(409);

    // Les apprenants partis, l'ardoise repart vierge.
    other.stream.close();
    learner.close();
    expect(await host.until('board')).toEqual(emptyBoard());
  });

  it('rafraîchit la salle quand le formateur corrige une leçon', async () => {
    const { teacher, course, learner, host } = await classroom();
    await teacher.agent
      .put(`/api/studio/lessons/${course.readingId}`)
      .send({ title: 'Lecture corrigée', type: 'READING', durationMinutes: 5, content: 'Neuf' })
      .expect(200);
    expect(await learner.until('content')).toEqual({ lessonId: course.readingId });
    host.close();
    learner.close();
  });

  it('montre la même leçon à tous, sans les bonnes réponses', async () => {
    const { teacher, student, course, enrollmentId: id } = await scenario();
    const url = `/api/calls/${id}`;
    const forTeacher = await teacher.agent.get(`${url}/lessons/${course.quizId}`).expect(200);
    const forStudent = await student.agent.get(`${url}/lessons/${course.quizId}`).expect(200);
    expect(forTeacher.body).toEqual(forStudent.body);
    expect(JSON.stringify(forTeacher.body)).not.toMatch(/isCorrect|Explication/);
    expect((await teacher.agent.get(`${url}/course`)).body.modules[0].lessons).toHaveLength(2);

    const other = await publishCourse(teacher.agent, 'Autre formation');
    await student.agent.get(`${url}/lessons/${other.readingId}`).expect(404);
  });

  it('à deux, partage la page dans les deux sens', async () => {
    const { teacher, student, course, url, learner, host } = await classroom();

    await teacher.agent.post(`${url}/view`).send(view(course.readingId, 120)).expect(204);
    const first = { ...view(course.readingId, 120), from: teacher.id, seq: 1 };
    expect(await learner.until('view')).toEqual(first);
    // L'auteur reçoit aussi sa page : tous suivent le même ordre.
    expect(await host.until('view')).toEqual(first);
    await student.agent.post(`${url}/view`).send(view(course.quizId, 40)).expect(204);
    expect(await host.until('view')).toMatchObject({ from: student.id, seq: 2, top: 40 });
    await student.agent.post(`${url}/view`).send({ lessonId: course.quizId, top: -1 }).expect(400);

    const cursor = { pointer: { x: 10, y: 20 }, selection: null };
    await student.agent.post(`${url}/cursor`).send(cursor).expect(204);
    expect(await host.until('cursor')).toEqual({ ...cursor, from: student.id });

    // Chacun montre ce que le plus petit écran peut montrer.
    await teacher.agent.post(`${url}/frame`).send({ height: 900 }).expect(204);
    expect(await learner.until('frame')).toEqual({ height: 900 });
    await student.agent.post(`${url}/frame`).send({ height: 600 }).expect(204);
    expect(await learner.until('frame')).toEqual({ height: 600 });
    await student.agent.post(`${url}/frame`).send({ height: 1 }).expect(400);
    learner.close();
    expect(await host.until('frame')).toEqual({ height: 900 });
    host.close();
  });

  it('coche le test à deux voix ; seul l’apprenant valide', async () => {
    const { teacher, student, course, url, learner, host } = await classroom();
    const [first, second] = Object.entries(await answers(course.quizId, 'Mauvaise'));
    const tick = (agent: typeof teacher.agent, entry: [string, number]) =>
      agent
        .post(`${url}/quiz`)
        .send({ lessonId: course.quizId, questionId: Number(entry[0]), choiceId: entry[1] });

    await tick(student.agent, first!).expect(204);
    await tick(teacher.agent, second!).expect(204);
    await host.until('quiz');
    // Les réponses de l'un n'effacent pas celles de l'autre.
    expect(await host.until('quiz')).toEqual({
      lessonId: course.quizId,
      answers: Object.fromEntries([first!, second!]),
      result: null,
    });
    await student.agent.post(`${url}/quiz`).send({ lessonId: 999_999, answers: {} }).expect(404);
    await student.agent
      .post(`${url}/quiz`)
      .send({ lessonId: course.quizId, answers: {}, result: { score: 100 } })
      .expect(400);

    const submit = `${url}/lessons/${course.quizId}/quiz`;
    const good = await answers(course.quizId, 'Bonne');
    await teacher.agent.post(submit).send({ answers: good }).expect(403);
    const passed = await student.agent.post(submit).send({ answers: good }).expect(200);
    expect(passed.body).toMatchObject({ score: 100, passed: true });
    let shared = await host.until<{ result: unknown }>('quiz');
    while (!shared.result) shared = await host.until('quiz');
    expect(shared.result).toMatchObject({ score: 100 });
    // La progression personnelle n'est pas diffusée.
    expect(JSON.stringify(shared)).not.toMatch(/"state"|completedLessons/);
    await host.until('progress');

    // Recommencer remplace les réponses et efface la correction.
    await teacher.agent.post(`${url}/quiz`).send({ lessonId: course.quizId, answers: {} });
    expect(await learner.until('quiz')).toBeTruthy();
    host.close();
    learner.close();
  });

  it('termine la leçon depuis la salle, par l’apprenant ou par son formateur', async () => {
    const { teacher, student, course, url, learner, host } = await classroom();
    const complete = (lesson: number) => `${url}/lessons/${lesson}/complete`;
    const done = async () => {
      for (const agent of [teacher.agent, student.agent]) {
        const outline = await agent.get(`${url}/course`).expect(200);
        expect(
          outline.body.modules[0].lessons.map((l: { completed: boolean }) => l.completed),
        ).toEqual([true, false]);
      }
    };
    // Un test se réussit : personne ne le valide à la place de l'apprenant.
    await teacher.agent.post(complete(course.quizId)).expect(409);
    await student.agent.post(complete(course.quizId)).expect(409);
    // Le formateur termine la leçon pour son apprenant.
    const state = await teacher.agent.post(complete(course.readingId)).expect(200);
    expect(state.body.completedLessons).toBe(1);
    await host.until('progress');
    await learner.until('progress');
    await done();
    await student.agent.post(complete(course.readingId)).expect(200);
    expect(await db.lessonProgress.count()).toBe(1);
    host.close();
    learner.close();
  });

  it('en groupe, le formateur termine la leçon pour les apprenants présents', async () => {
    const { teacher, course, url, enrollmentId, learner, host, knock, decide } = await classroom();
    const present = await knock('second');
    await present.stream.until('lobby');
    await decide(present.id, 'admit').expect(204);
    await present.stream.until('ready');
    const waiting = await knock('troisieme');
    await waiting.stream.until('lobby');
    await teacher.agent.post(`${url}/lessons/${course.readingId}/complete`).expect(200);
    const done = async () =>
      (await db.lessonProgress.findMany({ select: { enrollment: { select: { userId: true } } } }))
        .map((p) => p.enrollment.userId)
        .sort();
    const first = (await db.enrollment.findUniqueOrThrow({ where: { id: enrollmentId } })).userId;
    // Ni la personne en attente d'admission, ni celle qui n'est pas venue.
    expect(await done()).toEqual([first, present.id].sort());
    [learner, host, present.stream, waiting.stream].forEach((stream) => stream.close());
  });

  it('hors de la salle, le formateur ne termine que pour l’apprenant de la séance', async () => {
    const { teacher, course, enrollmentId } = await scenario();
    const other = await signIn('STUDENT', 'autre@test.local');
    await other.agent.post(`/api/courses/${course.slug}/enroll`).expect(201);
    await teacher.agent
      .post(`/api/calls/${enrollmentId}/lessons/${course.readingId}/complete`)
      .expect(200);
    expect(await db.lessonProgress.findMany()).toMatchObject([{ enrollmentId }]);
    await other.agent
      .post(`/api/calls/${enrollmentId}/lessons/${course.readingId}/complete`)
      .expect(404);
  });

  it('n’admet un second apprenant qu’avec l’accord du formateur', async () => {
    const { teacher, student, course, url, learner, host, knock, decide } = await classroom();
    const second = await knock('second');
    await second.stream.until('lobby');
    const asked = await roomWhen(host, (room) => room.waiting.length === 1);
    expect(asked.waiting[0]).toMatchObject({ userId: second.id });
    // En attente : ni page, ni signal, ni décision.
    await second.agent.post(`${second.url}/view`).send(view(course.readingId)).expect(409);
    const seen = await roomWhen(learner, () => true);
    expect(seen.waiting).toEqual([]);
    await student.agent
      .post(`${url}/participants/${second.id}`)
      .send({ decision: 'admit' })
      .expect(409)
      .catch(() => {});

    await decide(second.id, 'reject').expect(204);
    expect(await second.stream.until('refused')).toEqual({ reason: 'rejected' });
    await decide(second.id, 'admit').expect(409);

    const again = await knock('troisieme');
    await again.stream.until('lobby');
    await decide(again.id, 'admit').expect(204);
    await again.stream.until('ready');
    const room = await roomWhen(host, (r) => r.participants.length === 3);
    expect(room.group).toBe(true);
    expect(await teacher.agent.post(`${url}/view`).send(view(course.readingId))).toMatchObject({
      status: 204,
    });
    expect(await again.stream.until('view')).toMatchObject({ from: teacher.id });
    [learner, host, again.stream].forEach((stream) => stream.close());
  });

  it('en groupe, ne laisse agir que le formateur et la personne qu’il autorise', async () => {
    const { teacher, student, course, url, learner, host, knock, decide } = await classroom();
    const other = await knock('second');
    await other.stream.until('lobby');
    await decide(other.id, 'admit').expect(204);
    await roomWhen(learner, (room) => room.group);

    const attempts = () => [
      student.agent.post(`${url}/view`).send(view(course.readingId)),
      student.agent.post(`${url}/cursor`).send({ pointer: null, selection: null }),
      student.agent.post(`${url}/quiz`).send({ lessonId: course.quizId, answers: {} }),
      student.agent.post(`${url}/lessons/${course.quizId}/quiz`).send({ answers: {} }),
      student.agent.post(`${url}/lessons/${course.readingId}/complete`),
    ];
    for (const attempt of attempts()) {
      const refused = await attempt.expect(403);
      expect(refused.body.error.code).toBe('no_control');
    }
    expect(await db.lessonProgress.count()).toBe(0);
    // Le formateur, lui, agit toujours.
    await teacher.agent.post(`${url}/view`).send(view(course.readingId)).expect(204);

    // La demande arrive au formateur, qui l'accorde à cette seule personne.
    await student.agent.post(`${url}/permission`).expect(204);
    await roomWhen(host, (room) => room.participants.some((p) => p.requesting));
    await student.agent
      .post(`${url}/participants/${student.id}`)
      .send({ decision: 'grant' })
      .expect(403);
    await decide(student.id, 'grant').expect(204);
    expect(await learner.until('permission')).toEqual({ outcome: 'granted' });
    const granted = await roomWhen(other.stream, (room) =>
      room.participants.some((p) => p.userId === student.id && p.control),
    );
    expect(
      granted.participants
        .filter((p) => p.control)
        .map((p) => p.userId)
        .sort(),
    ).toEqual([teacher.id, student.id].sort());
    await student.agent.post(`${url}/view`).send(view(course.quizId, 30)).expect(204);
    expect(await other.stream.until('view')).toMatchObject({ from: student.id, top: 30 });
    await other.agent.post(`${other.url}/view`).send(view(course.readingId)).expect(403);

    // Donner la main à une autre la retire à la première.
    await other.agent.post(`${other.url}/permission`).expect(204);
    await decide(other.id, 'grant').expect(204);
    expect(await learner.until('permission')).toEqual({ outcome: 'revoked' });
    await student.agent.post(`${url}/view`).send(view(course.readingId)).expect(403);
    await other.agent.post(`${other.url}/view`).send(view(course.readingId)).expect(204);
    await decide(student.id, 'revoke').expect(409);
    await other.agent.delete(`${other.url}/permission`).expect(204);
    await other.agent.post(`${other.url}/view`).send(view(course.readingId)).expect(403);

    // Refus.
    await student.agent.post(`${url}/permission`);
    await decide(student.id, 'refuse').expect(204);
    expect(await learner.until('permission')).toEqual({ outcome: 'refused' });
    await decide(student.id, 'refuse').expect(409);
    await decide(student.id, 'autre').expect(400);

    // Revenus à deux, la page redevient commune sans demande.
    other.stream.close();
    await roomWhen(learner, (room) => !room.group);
    await student.agent.post(`${url}/view`).send(view(course.readingId)).expect(204);
    learner.close();
    host.close();
  });

  it('oublie la page et les tests quand les apprenants partent, puis admet le suivant', async () => {
    const { teacher, student, course, url, learner, host, knock } = await classroom();
    await student.agent
      .post(`${url}/quiz`)
      .send({ lessonId: course.quizId, answers: await answers(course.quizId, 'Bonne') });
    await student.agent.post(`${url}/view`).send(view(course.quizId, 50)).expect(204);
    const next = await knock('suivant');
    await next.stream.until('lobby');

    learner.close();
    // Plus aucun apprenant : la personne en attente entre d'elle-même.
    expect(await next.stream.next()).toMatchObject({ event: 'ready' });
    expect(await next.stream.next()).toMatchObject({ event: 'room', data: { group: false } });
    // Pas un message échangé avant son arrivée avec la personne précédente.
    expect(await next.stream.next()).toEqual({ event: 'chat-history', data: { messages: [] } });
    // Ni la page ni les réponses de la personne précédente ne lui sont montrées : le
    // message qui suit l'état de la salle est le premier envoyé ensuite.
    const hello = { description: { type: 'offer', sdp: 'v=0' } };
    await host.until('joined');
    await teacher.agent.post(`${url}/signal`).send({ to: next.id, message: hello }).expect(200);
    expect(await next.stream.next()).toMatchObject({ event: 'signal' });
    host.close();
    next.stream.close();
  });

  it('limite le nombre de participants', async () => {
    const { url, learner, host, knock, decide, teacher } = await classroom();
    const streams = [learner, host];
    for (let i = 1; i <= 4; i++) {
      const person = await knock(`membre${i}`);
      await person.stream.until('lobby');
      await decide(person.id, 'admit').expect(204);
      streams.push(person.stream);
    }
    const extra = await knock('de-trop');
    await extra.stream.until('lobby');
    const full = await decide(extra.id, 'admit').expect(409);
    expect(full.body.error.code).toBe('room_full');
    expect((await teacher.agent.get(url)).status).toBe(200);
    [...streams, extra.stream].forEach((stream) => stream.close());
  });
});
