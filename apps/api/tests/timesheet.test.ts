import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { db, publishCourse, resetDatabase, signIn } from './helpers.js';

beforeEach(resetDatabase);
afterAll(() => db.$disconnect());

type Account = Awaited<ReturnType<typeof signIn>>;

const RATE = 20_000;
const hoursAgo = (hours: number) => new Date(Date.now() - hours * 3600_000).toISOString();

async function teacherWithRate(email = 'prof@test.local') {
  const teacher = await signIn('INSTRUCTOR', email);
  await teacher.agent.put('/api/timesheet/rate').send({ hourlyRateAr: RATE }).expect(200);
  return teacher;
}

async function addEntry(teacher: Account, from: number, to: number) {
  const response = await teacher.agent
    .post('/api/timesheet/entries')
    .send({ startedAt: hoursAgo(from), endedAt: hoursAgo(to) })
    .expect(201);
  return response.body;
}

/** Envoie toutes les sessions en attente, avec le montant affiché. */
async function submit(teacher: Account) {
  const sheet = (await teacher.agent.get('/api/timesheet').expect(200)).body;
  const response = await teacher.agent
    .post('/api/timesheet/statements')
    .send({
      entryIds: sheet.entries.map((e: { id: number }) => e.id),
      expectedTotalAr: sheet.totalAr,
    })
    .expect(201);
  return response.body.items[0];
}

/** Recule le début du chronomètre en cours, comme s'il tournait depuis `seconds`. */
const age = (seconds: number) =>
  db.timeEntry.updateMany({
    where: { endedAt: null },
    data: { startedAt: new Date(Date.now() - seconds * 1000) },
  });

describe('chronomètre', () => {
  it('est réservé aux formateurs et exige un taux horaire', async () => {
    const student = await signIn('STUDENT');
    await student.agent.get('/api/timesheet').expect(403);
    await student.agent.post('/api/timesheet/timer/start').send({}).expect(403);

    const teacher = await signIn('INSTRUCTOR');
    const refused = await teacher.agent.post('/api/timesheet/timer/start').send({}).expect(409);
    expect(refused.body.error.code).toBe('rate_required');
    await teacher.agent.put('/api/timesheet/rate').send({ hourlyRateAr: 10 }).expect(400);
  });

  it('calcule le montant au taux figé au démarrage', async () => {
    const teacher = await teacherWithRate();
    const course = await publishCourse(teacher.agent);
    await teacher.agent
      .post('/api/timesheet/timer/start')
      .send({ courseId: course.id, note: 'Séance 1' })
      .expect(201);
    await age(5400);
    // Changer de taux pendant la session ne la modifie pas.
    await teacher.agent.put('/api/timesheet/rate').send({ hourlyRateAr: 50_000 });

    const stopped = await teacher.agent.post('/api/timesheet/timer/stop').expect(200);
    expect(stopped.body.outcome).toBe('saved');
    expect(stopped.body.timesheet.entries[0]).toMatchObject({
      rateAr: RATE,
      source: 'TIMER',
      courseTitle: 'Formation de test',
    });
    expect(stopped.body.timesheet.totalAr).toBe(30_000);
    expect(stopped.body.timesheet.running).toBeNull();
  });

  it('n’autorise qu’un chronomètre, même sur deux demandes simultanées', async () => {
    const teacher = await teacherWithRate();
    const start = () => teacher.agent.post('/api/timesheet/timer/start').send({});
    const [a, b] = await Promise.all([start(), start()]);
    expect([a.status, b.status].sort()).toEqual([201, 409]);
    expect(await db.timeEntry.count()).toBe(1);
  });

  it('écarte une session de moins d’une minute et limite un oubli à 12 heures', async () => {
    const teacher = await teacherWithRate();
    await teacher.agent.post('/api/timesheet/timer/start').send({}).expect(201);
    const short = await teacher.agent.post('/api/timesheet/timer/stop').expect(200);
    expect(short.body.outcome).toBe('discarded');
    await teacher.agent.post('/api/timesheet/timer/stop').expect(409);

    await teacher.agent.post('/api/timesheet/timer/start').send({}).expect(201);
    await age(30 * 3600);
    const long = await teacher.agent.post('/api/timesheet/timer/stop').expect(200);
    expect(long.body.outcome).toBe('capped');
    expect(long.body.timesheet.totalSeconds).toBe(12 * 3600);
  });
});

describe('saisie manuelle', () => {
  it('refuse les chevauchements, le futur et les durées impossibles', async () => {
    const teacher = await teacherWithRate();
    await addEntry(teacher, 5, 3);
    const send = (from: number, to: number) =>
      teacher.agent
        .post('/api/timesheet/entries')
        .send({ startedAt: hoursAgo(from), endedAt: hoursAgo(to) });

    await send(4, 2).expect(409);
    await send(1, -1).expect(400);
    await send(1, 2).expect(400);
    await send(30, 10).expect(400);
    await send(2, 1).expect(201);
    expect(await db.timeEntry.count()).toBe(2);
  });

  it('cache les sessions d’un formateur aux autres', async () => {
    const owner = await teacherWithRate('a@test.local');
    const other = await teacherWithRate('b@test.local');
    const sheet = await addEntry(owner, 3, 2);
    const id = sheet.entries[0].id;

    expect((await other.agent.get('/api/timesheet')).body.entries).toEqual([]);
    await other.agent.delete(`/api/timesheet/entries/${id}`).expect(404);
    await other.agent
      .post('/api/timesheet/statements')
      .send({ entryIds: [id], expectedTotalAr: RATE })
      .expect(409);
    await owner.agent.delete(`/api/timesheet/entries/${id}`).expect(200);
  });
});

describe('relevés et paiement', () => {
  it('fige le montant et verrouille les sessions envoyées', async () => {
    const teacher = await teacherWithRate();
    const sheet = await addEntry(teacher, 5, 3);
    const id = sheet.entries[0].id;
    const url = '/api/timesheet/statements';

    await teacher.agent
      .post(url)
      .send({ entryIds: [id], expectedTotalAr: 1 })
      .expect(409);
    const body = { entryIds: [id], expectedTotalAr: 40_000 };
    const [a, b] = await Promise.all([
      teacher.agent.post(url).send(body),
      teacher.agent.post(url).send(body),
    ]);
    expect([a.status, b.status].sort()).toEqual([201, 409]);
    expect(await db.paymentStatement.count()).toBe(1);

    await teacher.agent.delete(`/api/timesheet/entries/${id}`).expect(404);
    const after = (await teacher.agent.get('/api/timesheet')).body;
    expect(after.entries).toEqual([]);
  });

  it('suit le paiement jusqu’à la confirmation du formateur', async () => {
    const teacher = await teacherWithRate();
    const admin = await signIn('ADMIN');
    await addEntry(teacher, 5, 3);
    const statement = await submit(teacher);
    expect(statement).toMatchObject({ status: 'SUBMITTED', totalAr: 40_000, totalSeconds: 7200 });
    const received = `/api/timesheet/statements/${statement.id}/received`;
    const pay = `/api/admin/statements/${statement.id}/pay`;

    await teacher.agent.post(received).expect(409);
    await teacher.agent.post(pay).send({ method: 'CASH' }).expect(403);
    await admin.agent.post(pay).send({}).expect(400);
    const [a, b] = await Promise.all([
      admin.agent.post(pay).send({ method: 'MOBILE_MONEY', reference: 'MM-1' }),
      admin.agent.post(pay).send({ method: 'CASH' }),
    ]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);

    const done = await teacher.agent.post(received).expect(200);
    expect(done.body.items[0].status).toBe('RECEIVED');
    await admin.agent
      .post(`/api/admin/statements/${statement.id}/reject`)
      .send({ reason: 'Trop tard' })
      .expect(409);
  });

  it('rend les sessions modifiables après un refus, en gardant la copie du relevé', async () => {
    const teacher = await teacherWithRate();
    const admin = await signIn('ADMIN');
    await addEntry(teacher, 5, 3);
    const statement = await submit(teacher);

    const reject = `/api/admin/statements/${statement.id}/reject`;
    await admin.agent.post(reject).send({ reason: '' }).expect(400);
    const rejected = await admin.agent.post(reject).send({ reason: 'Heures à corriger' });
    expect(rejected.body.items[0]).toMatchObject({
      status: 'REJECTED',
      rejectionReason: 'Heures à corriger',
    });
    expect(rejected.body.items[0].lines).toHaveLength(1);
    expect((await teacher.agent.get('/api/timesheet')).body.entries).toHaveLength(1);
  });

  it('interdit de valider son propre paiement', async () => {
    const admin = await signIn('ADMIN');
    await admin.agent.put('/api/timesheet/rate').send({ hourlyRateAr: RATE }).expect(200);
    await addEntry(admin, 3, 2);
    const statement = await submit(admin);
    await admin.agent
      .post(`/api/admin/statements/${statement.id}/pay`)
      .send({ method: 'CASH' })
      .expect(403);
  });
});
