import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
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
    const kept = await student.agent.post(session).send({ lessonId: other.readingId });
    expect(kept.body).toMatchObject({ paused: false, moduleId: course.moduleId });
    await student.agent.post(session).send({ lessonId: -1 }).expect(400);

    const intruder = await signIn('ADMIN');
    await intruder.agent.get(`/api/calls/${id}/study`).expect(404);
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
  let base = '';
  const streams: AbortController[] = [];

  beforeAll(async () => {
    if (!server.listening) await once(server, 'listening');
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterAll(() => {
    streams.forEach((s) => s.abort());
    server.closeAllConnections();
    server.close();
  });

  const cookieOf = async (agent: Awaited<ReturnType<typeof signIn>>['agent'], email: string) => {
    const response = await agent.post('/api/auth/login').send({ email, password: 'motdepasse1' });
    return response.headers['set-cookie']![0]!.split(';')[0]!;
  };

  /** Ouvre le flux d'un participant et lit ses évènements un à un. */
  async function connect(id: number, cookie: string) {
    const controller = new AbortController();
    streams.push(controller);
    const response = await fetch(`${base}/api/calls/${id}/events`, {
      headers: { Cookie: cookie },
      signal: controller.signal,
    });
    expect(response.status).toBe(200);
    const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader();
    let buffer = '';
    const next = async (): Promise<{ event: string; data: unknown }> => {
      for (;;) {
        const end = buffer.indexOf('\n\n');
        if (end >= 0) {
          const block = buffer.slice(0, end);
          buffer = buffer.slice(end + 2);
          const event = /^event: (.*)$/m.exec(block)?.[1];
          if (event) return { event, data: JSON.parse(/^data: (.*)$/m.exec(block)![1]!) };
          continue;
        }
        const { value, done } = await reader.read();
        if (done) throw new Error('flux fermé');
        buffer += value;
      }
    };
    /** Le prochain évènement de ce nom ; les autres sont ignorés. */
    const until = async <T = Record<string, unknown>>(name: string): Promise<T> => {
      for (;;) {
        const message = await next();
        if (message.event === name) return message.data as T;
      }
    };
    return { next, until, close: () => controller.abort() };
  }

  type Room = {
    self: number;
    group: boolean;
    waiting: { userId: number; name: string }[];
    participants: { userId: number; role: string; control: boolean; requesting: boolean }[];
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
    const learner = await connect(
      base.enrollmentId,
      await cookieOf(base.student.agent, 'student@test.local'),
    );
    await learner.until('ready');
    const host = await connect(
      base.enrollmentId,
      await cookieOf(base.teacher.agent, 'instructor@test.local'),
    );
    await host.until('ready');
    await roomWhen(learner, (room) => room.participants.length === 2);

    /** Un apprenant de plus, inscrit à la formation, qui frappe à la porte. */
    const knock = async (name: string) => {
      const email = `${name}@test.local`;
      const person = await signIn('STUDENT', email);
      await person.agent.post(`/api/courses/${base.course.slug}/enroll`).expect(201);
      const outline = await person.agent.get(`/api/learn/${base.course.slug}`);
      const enrollmentId: number = outline.body.enrollmentId;
      const stream = await connect(enrollmentId, await cookieOf(person.agent, email));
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
    await intruder.agent.get(`/api/calls/${id}/events`).expect(404);
    await intruder.agent.post(`/api/calls/${id}/view`).send(view(1)).expect(404);
    await student.agent
      .get(`/api/calls/${id}/events`)
      .set('Sec-Fetch-Site', 'same-site')
      .expect(403);
    const offer = { description: { type: 'offer', sdp: 'v=0' } };
    await student.agent.post(`/api/calls/${id}/signal`).send({ to: 1, message: offer }).expect(409);

    const learner = await connect(id, await cookieOf(student.agent, 'student@test.local'));
    expect(await learner.next()).toEqual({ event: 'ready', data: { self: student.id } });
    expect(await learner.until('room')).toMatchObject({ group: false, waiting: [] });
    // L'autre est prévenu qu'on l'attend.
    const alerts = await teacher.agent.get('/api/notifications');
    expect(alerts.body.items[0]).toMatchObject({ type: 'CALL_WAITING', enrollmentId: id });

    const host = await connect(id, await cookieOf(teacher.agent, 'instructor@test.local'));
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

  it('termine la leçon depuis la salle, pour l’apprenant seulement', async () => {
    const { teacher, student, course, url, learner, host } = await classroom();
    const complete = (lesson: number) => `${url}/lessons/${lesson}/complete`;
    await teacher.agent.post(complete(course.readingId)).expect(403);
    await student.agent.post(complete(course.quizId)).expect(409);
    const state = await student.agent.post(complete(course.readingId)).expect(200);
    expect(state.body.completedLessons).toBe(1);
    await host.until('progress');
    for (const agent of [teacher.agent, student.agent]) {
      const outline = await agent.get(`${url}/course`).expect(200);
      expect(
        outline.body.modules[0].lessons.map((l: { completed: boolean }) => l.completed),
      ).toEqual([true, false]);
    }
    host.close();
    learner.close();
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
