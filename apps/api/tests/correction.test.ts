import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import * as rooms from '../src/features/calls/rooms.js';
import { moduleDeltas } from '../src/features/study/correction.js';
import { app, db, publishCourse, resetDatabase, signIn } from './helpers.js';

beforeEach(resetDatabase);
afterAll(() => db.$disconnect());

/** Recule les séances et leurs étapes, comme si elles dataient de `seconds`. */
async function age(seconds: number) {
  const back = (date: Date) => new Date(date.getTime() - seconds * 1000);
  for (const s of await db.studySession.findMany()) {
    await db.studySession.update({
      where: { id: s.id },
      data: {
        startedAt: back(s.startedAt),
        lastSeenAt: back(s.lastSeenAt),
        endedAt: s.endedAt ? back(s.endedAt) : null,
      },
    });
  }
  for (const s of await db.studyStep.findMany()) {
    await db.studyStep.update({
      where: { id: s.id },
      data: { startedAt: back(s.startedAt), endedAt: back(s.endedAt) },
    });
  }
  const enrollments = await db.enrollment.findMany({ where: { completedAt: { not: null } } });
  for (const e of enrollments) {
    await db.enrollment.update({
      where: { id: e.id },
      data: { completedAt: back(e.completedAt!) },
    });
  }
}

/** Un apprenant, un module à 3 600 Ar de l'heure (1 Ar la seconde), et une séance de 100 s. */
async function scenario() {
  const teacher = await signIn('INSTRUCTOR');
  const admin = await signIn('ADMIN');
  const student = await signIn('STUDENT');
  const course = await publishCourse(teacher.agent);
  await db.module.update({ where: { id: course.moduleId }, data: { hourlyRateAr: 3600 } });
  await student.agent.post(`/api/courses/${course.slug}/enroll`).expect(201);
  const base = `/api/learn/${course.slug}`;
  const { enrollmentId } = (await student.agent.get(base).expect(200)).body;
  /** Une séance close d'environ `seconds` secondes sur la lecture. */
  const study = async (seconds: number) => {
    const ping = () =>
      student.agent.post(`${base}/session`).send({ lessonId: course.readingId, resume: true });
    await ping().expect(200);
    // Les signaux sont espacés de moins que le délai d'abandon.
    for (let past = 0; past < seconds; past += 100) {
      await age(Math.min(100, seconds - past));
      await ping().expect(200);
    }
    await student.agent.post(`${base}/session/stop`).send({ paused: true }).expect(200);
  };
  const billing = async () => (await student.agent.get(base).expect(200)).body.billing;
  const timing = async () =>
    (await admin.agent.get(`/api/learners/${enrollmentId}/timing`).expect(200)).body;
  const correct = (
    sessionId: number,
    seconds: number,
    reason = 'Coupure réseau',
    agent = admin.agent,
  ) => agent.patch(`/api/learners/${enrollmentId}/sessions/${sessionId}`).send({ seconds, reason });
  return { teacher, admin, student, course, base, enrollmentId, study, billing, timing, correct };
}

const about = (value: number, expected: number) => {
  expect(value).toBeGreaterThanOrEqual(expected - 2);
  expect(value).toBeLessThanOrEqual(expected + 2);
};

describe('correction de la durée d’une séance', () => {
  it('change le temps écoulé et le montant facturé, avec sa trace', async () => {
    const t = await scenario();
    await t.study(300);
    const [session] = (await t.timing()).sessions;
    about(session.seconds, 300);
    about((await t.billing()).billedSeconds, 300);

    const shorter = await t.correct(session.id, 120, 'Pause oubliée').expect(200);
    expect(shorter.body.sessions[0]).toMatchObject({ seconds: 120, inCall: false });
    expect(shorter.body.totalSeconds).toBe(120);
    expect(shorter.body.sessions[0].corrections).toEqual([
      expect.objectContaining({
        beforeSeconds: session.seconds,
        afterSeconds: 120,
        reason: 'Pause oubliée',
        authorName: 'Compte ADMIN',
      }),
    ]);
    // Le détail par leçon et la facturation suivent (1 Ar la seconde).
    about(shorter.body.lessons[0].seconds, 120);
    about((await t.billing()).billedSeconds, 120);
    about((await t.billing()).billedAr, 120);
    // L'apprenant voit la correction et son motif.
    const own = await t.student.agent.get(`${t.base}/timing`).expect(200);
    expect(own.body.sessions[0].corrections[0].reason).toBe('Pause oubliée');

    // Allonger : la séance doit avoir pu durer autant.
    await age(1000);
    await t.correct(session.id, 600).expect(200);
    about((await t.billing()).billedSeconds, 600);
    expect((await t.timing()).totalSeconds).toBe(600);
    expect((await t.timing()).sessions[0].corrections).toHaveLength(2);
    // La même durée ne laisse pas de trace.
    await t.correct(session.id, 600).expect(200);
    expect(await db.studyCorrection.count()).toBe(2);
    // À zéro, plus rien n'est facturé.
    await t.correct(session.id, 0).expect(200);
    expect((await t.billing()).billedSeconds).toBe(0);
  });

  it('ajuste le temps figé d’une formation terminée, sans toucher aux révisions', async () => {
    const t = await scenario();
    await t.study(200);
    await t.student.agent.post(`${t.base}/lessons/${t.course.readingId}/complete`).expect(200);
    const questions = await db.question.findMany({
      where: { lessonId: t.course.quizId },
      include: { choices: true },
    });
    const answers = Object.fromEntries(
      questions.map((q) => [q.id, q.choices.find((c) => c.isCorrect)!.id]),
    );
    await t.student.agent
      .post(`${t.base}/lessons/${t.course.quizId}/quiz`)
      .send({ answers })
      .expect(200);
    await age(50);
    await t.study(100);
    const frozen = async () =>
      (await db.enrollment.findUniqueOrThrow({ where: { id: t.enrollmentId } })).finalSeconds!;
    const final = await frozen();
    about(final, 200);
    about((await t.billing()).billedSeconds, 200);
    const [revision, first] = (await t.timing()).sessions;

    await t.correct(revision.id, 10).expect(200);
    expect(await frozen()).toBe(final);
    about((await t.billing()).billedSeconds, 200);

    await t.correct(first.id, 80).expect(200);
    about(await frozen(), 80);
    about((await t.billing()).billedSeconds, 80);
  });

  it('est réservée aux administrateurs, et refuse une correction impossible', async () => {
    const t = await scenario();
    await t.study(100);
    const [session] = (await t.timing()).sessions;
    await t.correct(session.id, 50, 'Essai', t.teacher.agent).expect(403);
    await t.correct(session.id, 50, 'Essai', t.student.agent).expect(403);
    await request(app)
      .patch(`/api/learners/${t.enrollmentId}/sessions/${session.id}`)
      .send({ seconds: 50, reason: 'Essai' })
      .expect(401);
    await t.correct(session.id, 50, 'a').expect(400);
    await t.correct(session.id, -1).expect(400);
    await t.correct(session.id, 13 * 3600).expect(400);
    await t.correct(session.id, 3600).expect(400);
    await t.correct(session.id + 99, 50).expect(404);
    await t.admin.agent
      .patch(`/api/learners/${t.enrollmentId + 99}/sessions/${session.id}`)
      .send({ seconds: 50, reason: 'Essai' })
      .expect(404);
    // Une séance en cours ne se corrige pas.
    await age(30);
    await t.student.agent
      .post(`${t.base}/session`)
      .send({ lessonId: t.course.readingId, resume: true })
      .expect(200);
    const [running] = (await t.timing()).sessions;
    expect(running.running).toBe(true);
    const refused = await t.correct(running.id, 10).expect(409);
    expect(refused.body.error.code).toBe('session_running');
    expect(await db.studyCorrection.count()).toBe(0);
  });

  it('marque les séances passées dans la visio', async () => {
    const t = await scenario();
    const leave = rooms.join(
      t.course.id,
      { userId: t.student.id, name: 'Apprenant', avatarUrl: null, role: 'LEARNER' },
      { send: () => {}, close: () => {} },
    );
    await t.study(50);
    leave(true);
    await age(100);
    await t.study(50);
    const { sessions } = await t.timing();
    expect(sessions.map((s: { inCall: boolean }) => s.inCall)).toEqual([false, true]);
  });
});

describe('ajout d’une séance', () => {
  const ago = (seconds: number) => new Date(Date.now() - seconds * 1000).toISOString();
  async function ready() {
    const t = await scenario();
    const add = (startedAt: string, seconds: number, over: object = {}, agent = t.admin.agent) =>
      agent.post(`/api/learners/${t.enrollmentId}/sessions`).send({
        startedAt,
        seconds,
        lessonId: t.course.readingId,
        reason: 'Séance suivie en salle',
        ...over,
      });
    return { ...t, add };
  }

  it('compte et facture la séance saisie, avec sa trace', async () => {
    const t = await ready();
    const startedAt = ago(7200);
    const added = await t.add(startedAt, 3600).expect(201);
    expect(added.body.program.map((l: { lessonId: number }) => l.lessonId)).toContain(
      t.course.readingId,
    );
    expect(added.body.totalSeconds).toBe(3600);
    expect(added.body.lessons[0]).toMatchObject({ lessonId: t.course.readingId, seconds: 3600 });
    expect(added.body.sessions[0]).toMatchObject({
      startedAt,
      seconds: 3600,
      manual: true,
      running: false,
      corrections: [
        expect.objectContaining({
          beforeSeconds: 0,
          afterSeconds: 3600,
          reason: 'Séance suivie en salle',
          authorName: 'Compte ADMIN',
        }),
      ],
    });
    expect(await t.billing()).toMatchObject({ billedSeconds: 3600, billedAr: 3600 });
    // Elle se corrige comme les autres.
    await t.correct(added.body.sessions[0].id, 600).expect(200);
    expect((await t.billing()).billedSeconds).toBe(600);
  });

  it('ne lève pas la pause, et laisse la séance en cours en tête', async () => {
    const t = await ready();
    await t.study(50);
    await age(1000);
    // Après la séance mise en pause : une visite sans reprise ne relance rien.
    await t.add(ago(500), 100).expect(201);
    const quiet = await t.student.agent
      .post(`${t.base}/session`)
      .send({ lessonId: t.course.readingId })
      .expect(200);
    expect(quiet.body).toMatchObject({ startedAt: null, paused: true });
    // Pendant une séance en cours, on ajoute avant elle, pas par-dessus.
    await t.student.agent
      .post(`${t.base}/session`)
      .send({ lessonId: t.course.readingId, resume: true })
      .expect(200);
    await age(30);
    await t.student.agent
      .post(`${t.base}/session`)
      .send({ lessonId: t.course.readingId })
      .expect(200);
    await t.add(ago(100), 80).expect(409);
    await t.add(ago(3000), 100).expect(201);
    expect((await t.timing()).sessions[0].running).toBe(true);
  });

  it('entre dans le temps figé seulement si elle précède la fin de la formation', async () => {
    const t = await ready();
    const completedAt = new Date(Date.now() - 3600_000);
    await db.enrollment.update({
      where: { id: t.enrollmentId },
      data: { completedAt, finalSeconds: 0 },
    });
    await t.add(ago(1800), 600).expect(201);
    expect((await t.billing()).billedSeconds).toBe(0);
    const before = await t.add(ago(7200), 900).expect(201);
    expect(before.body.finalSeconds).toBe(900);
    expect((await t.billing()).billedSeconds).toBe(900);
  });

  it('est réservé aux administrateurs, et refuse une séance impossible', async () => {
    const t = await ready();
    await t.add(ago(7200), 3600, {}, t.teacher.agent).expect(403);
    await t.add(ago(7200), 3600, {}, t.student.agent).expect(403);
    await t.add('hier', 600).expect(400);
    await t.add(ago(7200), 30).expect(400);
    await t.add(ago(100_000), 13 * 3600).expect(400);
    await t.add(ago(7200), 600, { reason: '' }).expect(400);
    const future = await t.add(ago(60), 600).expect(400);
    expect(future.body.error.code).toBe('future_session');
    const other = await publishCourse(t.teacher.agent, 'Autre formation');
    await t.add(ago(7200), 600, { lessonId: other.readingId }).expect(404);
    await t.add(ago(7200), 3600).expect(201);
    // Chevauchement par le début, par la fin, ou en englobant la séance.
    for (const [start, length] of [
      [7500, 600],
      [4000, 600],
      [8000, 6000],
    ] as const) {
      const refused = await t.add(ago(start), length).expect(409);
      expect(refused.body.error.code).toBe('session_overlap');
    }
    expect(await db.studySession.count()).toBe(1);
    await t.admin.agent
      .post(`/api/learners/${t.enrollmentId + 99}/sessions`)
      .send({
        startedAt: ago(7200),
        seconds: 600,
        lessonId: t.course.readingId,
        reason: 'Essai',
      })
      .expect(404);
  });
});

describe('répartition par chapitre', () => {
  const at = (seconds: number) => new Date(seconds * 1000);
  const steps = [
    { moduleId: 1, startedAt: at(0), endedAt: at(100) },
    { moduleId: 2, startedAt: at(100), endedAt: at(250) },
  ];
  const deltas = (oldEnd: number, newEnd: number, fallback: number | null = 2) =>
    Object.fromEntries(
      moduleDeltas({ startedAt: at(0), oldEnd: at(oldEnd), newEnd: at(newEnd), steps, fallback }),
    );

  it('retire le temps à la fin, chapitre par chapitre', () => {
    expect(deltas(250, 200)).toEqual({ 2: -50 });
    expect(deltas(250, 40)).toEqual({ 1: -60, 2: -150 });
    // Le temps qu'aucune étape ne décrit va au dernier chapitre de la séance.
    expect(deltas(300, 200)).toEqual({ 2: -100 });
    expect(deltas(300, 250, null)).toEqual({});
  });

  it('ajoute le temps à la dernière étape', () => {
    expect(deltas(250, 400)).toEqual({ 2: 150 });
  });
});
