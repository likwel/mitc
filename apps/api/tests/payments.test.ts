import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { billingOf, moduleBalances, type Followed } from '../src/features/payments/balance.js';
import { app, db, publishCourse, resetDatabase, signIn } from './helpers.js';

beforeEach(resetDatabase);
afterAll(() => db.$disconnect());

const module = (id: number, minutes: number, hourlyRateAr: number | null) => ({
  id,
  title: `Module ${id}`,
  hourlyRateAr,
  lessons: [{ id: id * 10, durationMinutes: minutes }],
});

describe('facturation et répartition des règlements', () => {
  // 12 000 Ar puis 6 000 Ar estimés ; une demi-heure passée sur le premier.
  const modules = [module(1, 60, 12_000), module(2, 30, 12_000)];
  const work = (patch: Partial<Followed> = {}): Followed => ({
    doneLessonIds: [],
    seconds: new Map([[1, 1800]]),
    completed: false,
    payments: [],
    ...patch,
  });
  const split = (patch: Partial<Followed> = {}) => moduleBalances(modules, null, work(patch));
  const pay = (moduleId: number | null, amountAr: number) => [{ moduleId, amountAr }];

  it('facture le temps passé et laisse payer d’avance jusqu’à l’estimation', () => {
    const { modules: lines, payableAr } = split();
    expect(lines.map((l) => [l.billedAr, l.status, l.payableAr])).toEqual([
      [6000, 'UNPAID', 12_000],
      [0, 'NONE', 6000],
    ]);
    expect(payableAr).toBe(18_000);
  });

  it('couvre d’abord le temps facturé avec un règlement global', () => {
    const lines = split({
      seconds: new Map([
        [1, 1800],
        [2, 900],
      ]),
      payments: pay(null, 9000),
    }).modules;
    // 6 000 puis 3 000 facturés : tout est couvert avant la moindre avance.
    expect(lines.map((l) => [l.paidAr, l.status])).toEqual([
      [6000, 'PAID'],
      [3000, 'PAID'],
    ]);
    expect(split({ payments: pay(null, 15_000) }).modules.map((l) => l.status)).toEqual([
      'ADVANCE',
      'ADVANCE',
    ]);
  });

  it('suit le dépassement de l’estimation', () => {
    const over = split({ seconds: new Map([[1, 7200]]) });
    expect(over.modules[0]).toMatchObject({ priceAr: 12_000, billedAr: 24_000, payableAr: 24_000 });
    expect(over.payableAr).toBe(30_000);
  });

  it('terminée, ne réclame que le facturé et montre le trop-perçu', () => {
    const done = split({ completed: true, payments: pay(null, 10_000) });
    expect(done.modules.map((l) => [l.paidAr, l.status])).toEqual([
      [6000, 'PAID'],
      [0, 'NONE'],
    ]);
    expect(done).toMatchObject({ creditAr: 4000, payableAr: 0 });
  });

  it('respecte le module désigné, et reporte le surplus', () => {
    const { modules: lines } = split({ payments: pay(2, 8000) });
    expect(lines.map((l) => l.paidAr)).toEqual([2000, 6000]);
    expect(split({ payments: pay(99, 20_000) }).creditAr).toBe(2000);
  });

  it('garde l’impayé d’un module travaillé quand un autre est réglé d’avance', () => {
    const billing = billingOf(modules, null, work({ payments: pay(2, 6000) }));
    expect(billing).toMatchObject({ billedAr: 6000, paidAr: 6000, lateAr: 6000 });
    expect(billingOf(modules, null, work({ payments: pay(null, 2000) })).lateAr).toBe(4000);
  });

  it('ne chiffre pas un module sans tarif', () => {
    const result = moduleBalances([module(1, 60, null)], null, work({ payments: pay(1, 500) }));
    expect(result.modules[0]).toMatchObject({ status: 'UNPRICED', paidAr: 500, billedAr: null });
    expect(result.payableAr).toBeNull();
  });
});

/** Deux modules à 12 000 Ar/h : 60 min (12 000 Ar) et 30 min (6 000 Ar). */
async function scenario() {
  const teacher = await signIn('INSTRUCTOR');
  const student = await signIn('STUDENT');
  const course = await publishCourse(teacher.agent);
  await db.lesson.update({ where: { id: course.readingId }, data: { durationMinutes: 55 } });
  const second = (
    await teacher.agent.post(`/api/studio/courses/${course.id}/modules`).send({ title: 'Module 2' })
  ).body.modules[1];
  await teacher.agent
    .post(`/api/studio/modules/${second.id}/lessons`)
    .send({ title: 'Suite', type: 'READING', durationMinutes: 30, content: 'Texte' })
    .expect(201);
  await teacher.agent.put('/api/timesheet/rate').send({ hourlyRateAr: 12_000 }).expect(200);
  await student.agent.post(`/api/courses/${course.slug}/enroll`).expect(201);
  const { id } = await db.enrollment.findFirstOrThrow();
  const url = `/api/learners/${id}/payments`;
  const payment = (patch = {}) => ({
    amountAr: 5000,
    method: 'CASH',
    paidOn: new Date().toISOString().slice(0, 10),
    ...patch,
  });
  const mine = async () => (await student.agent.get(`/api/learn/${course.slug}/payments`)).body;
  return { teacher, student, course, second: second.id as number, id, url, payment, mine };
}

describe('règlements des apprenants', () => {
  it('enregistre un règlement par module ou pour la formation', async () => {
    const t = await scenario();
    const first = await t.teacher.agent
      .post(t.url)
      .send(t.payment({ moduleId: t.course.moduleId, reference: 'Reçu 12' }))
      .expect(201);
    expect(first.body.billing).toMatchObject({ totalAr: 18_000, paidAr: 5000 });
    // Rien n'est encore facturé : c'est une avance.
    expect(first.body.modules[0]).toMatchObject({ paidAr: 5000, status: 'ADVANCE' });
    expect(first.body.records[0]).toMatchObject({
      moduleTitle: 'Module 1',
      reference: 'Reçu 12',
      recordedBy: 'Compte INSTRUCTOR',
      cancelledAt: null,
    });
    const second = await t.teacher.agent
      .post(t.url)
      .send(t.payment({ amountAr: 13_000 }))
      .expect(201);
    expect(second.body.modules.map((m: { paidAr: number }) => m.paidAr)).toEqual([12_000, 6000]);
    // L'apprenant voit le même compte, et le reste apparaît partout.
    expect(await t.mine()).toEqual(second.body);
    const listed = (await t.teacher.agent.get('/api/learners')).body.items[0];
    expect(listed.billing.paidAr).toBe(18_000);
    const enrollment = (await t.student.agent.get('/api/me/enrollments')).body.items[0];
    expect(enrollment.billing.paidAr).toBe(18_000);
    const detail = (await t.student.agent.get(`/api/courses/${t.course.slug}`)).body;
    expect(detail.billing.paidAr).toBe(18_000);
  });

  it('refuse de dépasser le reste à payer, même à deux en même temps', async () => {
    const t = await scenario();
    const tooMuch = await t.teacher.agent
      .post(t.url)
      .send(t.payment({ moduleId: t.second, amountAr: 6100 }))
      .expect(409);
    expect(tooMuch.body.error.code).toBe('over_payment');
    const both = await Promise.all(
      [1, 2].map(() => t.teacher.agent.post(t.url).send(t.payment({ amountAr: 10_000 }))),
    );
    expect(both.map((r) => r.status).sort()).toEqual([201, 409]);
    await t.teacher.agent
      .post(t.url)
      .send(t.payment({ amountAr: 8000 }))
      .expect(201);
    const full = await t.teacher.agent.post(t.url).send(t.payment()).expect(409);
    expect(full.body.error.message).toMatch(/Rien à encaisser/);
  });

  it('annule sans effacer', async () => {
    const t = await scenario();
    const saved = (await t.teacher.agent.post(t.url).send(t.payment()).expect(201)).body;
    const record = `${t.url}/${saved.records[0].id}`;
    const after = (await t.teacher.agent.delete(record).expect(200)).body;
    expect(after.billing.paidAr).toBe(0);
    expect(after.records).toHaveLength(1);
    expect(after.records[0].cancelledAt).not.toBeNull();
    await t.teacher.agent.delete(record).expect(404);
    expect(await db.learnerPayment.count()).toBe(1);
  });

  it('garde le montant d’un module supprimé au crédit de la formation', async () => {
    const t = await scenario();
    await t.teacher.agent
      .post(t.url)
      .send(t.payment({ moduleId: t.second, amountAr: 6000 }))
      .expect(201);
    await t.teacher.agent.delete(`/api/studio/modules/${t.second}`).expect(200);
    const account = await t.mine();
    expect(account.modules[0].paidAr).toBe(6000);
    expect(account.records[0].moduleTitle).toBe('Module 2');
  });

  it('refuse les données invalides et un module d’une autre formation', async () => {
    const t = await scenario();
    const other = await publishCourse(t.teacher.agent, 'Autre formation');
    await t.teacher.agent
      .post(t.url)
      .send(t.payment({ moduleId: other.moduleId }))
      .expect(404);
    for (const patch of [
      { amountAr: 0 },
      { amountAr: 10.5 },
      { method: 'CARTE' },
      { paidOn: '2099-01-01' },
      { paidOn: 'hier' },
    ]) {
      await t.teacher.agent.post(t.url).send(t.payment(patch)).expect(400);
    }
    expect(await db.learnerPayment.count()).toBe(0);
  });

  it('réserve l’enregistrement au formateur du cours et à l’administrateur', async () => {
    const t = await scenario();
    await t.student.agent.post(t.url).send(t.payment()).expect(403);
    await t.student.agent.get(t.url).expect(403);
    await request(app).post(t.url).send(t.payment()).expect(401);
    const stranger = await signIn('INSTRUCTOR', 'autre@test.local');
    await stranger.agent.get(t.url).expect(404);
    await stranger.agent.post(t.url).send(t.payment()).expect(404);
    const admin = await signIn('ADMIN');
    await admin.agent.post(t.url).send(t.payment()).expect(201);
    const classmate = await signIn('STUDENT', 'voisin@test.local');
    await classmate.agent.get(`/api/learn/${t.course.slug}/payments`).expect(404);
  });
});

describe('tableau de bord des règlements', () => {
  it('rassemble les totaux, les mois, les moyens et l’historique', async () => {
    const t = await scenario();
    const day = (offset: number) => {
      const date = new Date();
      return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + offset, 1))
        .toISOString()
        .slice(0, 10);
    };
    await db.chapterTime.create({
      data: { enrollmentId: t.id, moduleId: t.course.moduleId, seconds: 1800 },
    });
    const post = (patch: object) => t.teacher.agent.post(t.url).send(t.payment(patch)).expect(201);
    await post({ amountAr: 2000, paidOn: day(-2), method: 'MOBILE_MONEY' });
    const last = (await post({ amountAr: 1000 })).body.records[0];
    await post({ amountAr: 500 });
    await t.teacher.agent.delete(`${t.url}/${last.id}`).expect(200);

    const board = (await t.teacher.agent.get('/api/payments/dashboard').expect(200)).body;
    expect(board.totals).toEqual({
      billedAr: 6000,
      paidAr: 2500,
      lateAr: 3500,
      advanceAr: 0,
      lateCount: 1,
      accountCount: 1,
      unpricedCount: 0,
    });
    expect(board.months).toHaveLength(6);
    expect(board.months.at(-1)).toMatchObject({ amountAr: 500, count: 1 });
    expect(board.months.at(-3)).toMatchObject({ month: day(-2).slice(0, 7), amountAr: 2000 });
    expect(board.methods).toContainEqual({ method: 'MOBILE_MONEY', amountAr: 2000, count: 1 });
    expect(board.accounts[0]).toMatchObject({ learnerName: 'Compte STUDENT', enrollmentId: t.id });
    // L'historique garde le règlement annulé, sans le compter.
    expect(board.records).toHaveLength(3);
    expect(board.records.filter((r: { cancelledAt: string | null }) => r.cancelledAt)).toHaveLength(
      1,
    );

    const admin = await signIn('ADMIN');
    expect((await admin.agent.get('/api/payments/dashboard')).body.totals.paidAr).toBe(2500);
    const stranger = await signIn('INSTRUCTOR', 'autre@test.local');
    const empty = (await stranger.agent.get('/api/payments/dashboard').expect(200)).body;
    expect(empty).toMatchObject({ accounts: [], records: [], totals: { paidAr: 0 } });
    await t.student.agent.get('/api/payments/dashboard').expect(403);
    await request(app).get('/api/payments/dashboard').expect(401);
  });
});

describe('carnet de notes', () => {
  it('garde à chacun ses notes, et à lui seul', async () => {
    const t = await scenario();
    const url = `/api/courses/${t.course.slug}/note`;
    expect((await t.student.agent.get(url)).body).toEqual({ content: '', updatedAt: null });
    await t.student.agent.put(url).send({ content: '# Mes notes' }).expect(200);
    await t.student.agent.put(url).send({ content: '# Revu' }).expect(200);
    await t.teacher.agent.put(url).send({ content: 'À rappeler' }).expect(200);
    expect((await t.student.agent.get(url)).body.content).toBe('# Revu');
    expect((await t.teacher.agent.get(url)).body.content).toBe('À rappeler');
    await t.student.agent
      .put(url)
      .send({ content: 'a'.repeat(20_001) })
      .expect(400);
    const stranger = await signIn('STUDENT', 'autre@test.local');
    await stranger.agent.get(url).expect(403);
    await request(app).get(url).expect(401);
  });
});
