import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { app, db, publishCourse, resetDatabase, signIn } from './helpers.js';

beforeEach(resetDatabase);
afterAll(() => db.$disconnect());

/** Une formation à deux modules : 60 min et 30 min. */
async function scenario() {
  const teacher = await signIn('INSTRUCTOR');
  const course = await publishCourse(teacher.agent);
  const studio = `/api/studio/courses/${course.id}`;
  await db.lesson.update({ where: { id: course.readingId }, data: { durationMinutes: 55 } });
  const second = (
    await teacher.agent.post(`${studio}/modules`).send({ title: 'Module 2' }).expect(201)
  ).body.modules[1];
  await teacher.agent
    .post(`/api/studio/modules/${second.id}/lessons`)
    .send({ title: 'Suite', type: 'READING', durationMinutes: 30, content: 'Texte' })
    .expect(201);
  const detail = async () => (await request(app).get(`/api/courses/${course.slug}`)).body;
  const card = async () => (await request(app).get('/api/courses')).body.items[0];
  return { teacher, course, studio, second: second.id as number, detail, card };
}

const rate = (hourlyRateAr: number | null) => ({ title: 'Module', hourlyRateAr });

describe('tarif par module', () => {
  it('applique le tarif du module, sinon celui du formateur', async () => {
    const { teacher, course, studio, second, detail } = await scenario();
    await teacher.agent.patch(studio).send({ showPriceInLists: true }).expect(200);
    // Aucun tarif nulle part : « Non défini ».
    expect((await detail()).price).toEqual({
      totalAr: null,
      hourlyMinAr: null,
      hourlyMaxAr: null,
    });

    const first = `/api/studio/modules/${course.moduleId}`;
    await teacher.agent.patch(first).send(rate(20_000)).expect(200);
    // Un module reste sans tarif : le total serait faux.
    let body = await detail();
    expect(body.price.totalAr).toBeNull();
    expect(body.modules.map((m: { priceAr: number | null }) => m.priceAr)).toEqual([20_000, null]);

    await teacher.agent.put('/api/timesheet/rate').send({ hourlyRateAr: 10_000 }).expect(200);
    body = await detail();
    expect(body.price).toEqual({ totalAr: 25_000, hourlyMinAr: 10_000, hourlyMaxAr: 20_000 });
    expect(body.modules[1]).toMatchObject({
      ownRateAr: null,
      hourlyRateAr: 10_000,
      priceAr: 5000,
    });

    // Tarif propre retiré : retour à celui du formateur.
    await teacher.agent.patch(first).send(rate(null)).expect(200);
    expect((await detail()).price.totalAr).toBe(15_000);
    // Absent de la demande : inchangé.
    const own = `/api/studio/modules/${second}`;
    await teacher.agent.patch(own).send(rate(30_000)).expect(200);
    await teacher.agent.patch(own).send({ title: 'Renommé' }).expect(200);
    expect((await detail()).modules[1].ownRateAr).toBe(30_000);
    await teacher.agent.patch(own).send(rate(10)).expect(400);
  });

  it('réserve les tarifs au formateur de la formation', async () => {
    const { course } = await scenario();
    const other = await signIn('INSTRUCTOR', 'autre@test.local');
    await other.agent.patch(`/api/studio/modules/${course.moduleId}`).send(rate(5000)).expect(404);
  });

  it('masque le prix par heure, dans les listes et sur la fiche, par défaut', async () => {
    const { teacher, course, studio, detail, card } = await scenario();
    await teacher.agent.put('/api/timesheet/rate').send({ hourlyRateAr: 12_000 }).expect(200);
    expect((await card()).price).toBeNull();
    const hidden = await detail();
    expect(hidden.hourlyPriceShown).toBe(false);
    // Seul le total estimatif reste : aucun tarif, même par module, ne quitte le serveur.
    expect(hidden.price).toEqual({ totalAr: 18_000, hourlyMinAr: null, hourlyMaxAr: null });
    const noRate = { ownRateAr: null, hourlyRateAr: null, priceAr: null };
    for (const module of hidden.modules) expect(module).toMatchObject(noRate);
    // Le créateur non plus ne le voit pas sur la fiche publique.
    const asOwner = (await teacher.agent.get(`/api/courses/${course.slug}`)).body;
    expect(asOwner.price.hourlyMinAr).toBeNull();
    // Ni dans le lecteur, ni en salle de cours.
    const reader = await signIn('STUDENT', 'lecteur@test.local');
    await reader.agent.post(`/api/courses/${course.slug}/enroll`).expect(201);
    const outline = (await reader.agent.get(`/api/learn/${course.slug}`).expect(200)).body;
    expect(outline.modules[0]).toMatchObject(noRate);
    const room = await teacher.agent.get(`/api/calls/${outline.enrollmentId}/course`).expect(200);
    expect(room.body.modules[0]).toMatchObject(noRate);
    // Le studio le montre toujours à son propriétaire.
    const own = (await teacher.agent.get('/api/studio/courses')).body.items[0];
    expect(own).toMatchObject({ showPriceInLists: false, price: { totalAr: 18_000 } });

    await teacher.agent.patch(studio).send({ showPriceInLists: true }).expect(200);
    expect((await card()).price).toMatchObject({ hourlyMinAr: 12_000 });
    const shown = await detail();
    expect(shown.hourlyPriceShown).toBe(true);
    expect(shown.price).toMatchObject({ hourlyMinAr: 12_000, hourlyMaxAr: 12_000 });
    expect(shown.modules[0]).toMatchObject({ hourlyRateAr: 12_000 });
    const student = await signIn('STUDENT');
    await student.agent.post(`/api/courses/${course.slug}/enroll`).expect(201);
    const mine = (await student.agent.get('/api/me/enrollments')).body.items[0];
    expect(mine.course.price).toMatchObject({ hourlyMinAr: 12_000 });
  });

  it('règle l’affichage de toutes ses formations d’un coup, pas celles des autres', async () => {
    const { teacher } = await scenario();
    const other = await signIn('INSTRUCTOR', 'autre@test.local');
    await publishCourse(other.agent, 'Chez un autre');
    await publishCourse(teacher.agent, 'Seconde');
    const student = await signIn('STUDENT');
    await student.agent.post('/api/studio/price-display').send({ show: true }).expect(403);

    const before = await db.course.findMany({ orderBy: { id: 'asc' } });
    await teacher.agent.post('/api/studio/price-display').send({ show: true }).expect(204);
    const after = await db.course.findMany({ orderBy: { id: 'asc' } });
    expect(after.map((c) => c.showPriceInLists)).toEqual([true, false, true]);
    expect(after.map((c) => c.updatedAt)).toEqual(before.map((c) => c.updatedAt));

    await teacher.agent.post('/api/studio/price-display').send({ show: false }).expect(204);
    expect(await db.course.count({ where: { showPriceInLists: true } })).toBe(0);
  });
});

describe('facturation du temps passé', () => {
  /** Module 1 : lecture de 55 min et quiz de 5 min ; module 2 : 30 min. */
  async function followed() {
    const base = await scenario();
    const student = await signIn('STUDENT');
    await student.agent.post(`/api/courses/${base.course.slug}/enroll`).expect(201);
    const enrollmentId = (await db.enrollment.findFirstOrThrow()).id;
    const detail = async () =>
      (await student.agent.get(`/api/courses/${base.course.slug}`).expect(200)).body;
    const learn = `/api/learn/${base.course.slug}`;
    const complete = () =>
      student.agent.post(`${learn}/lessons/${base.course.readingId}/complete`).expect(200);
    /** Du temps déjà chronométré sur un module. */
    const worked = (moduleId: number, seconds: number) =>
      db.chapterTime.upsert({
        where: { enrollmentId_moduleId: { enrollmentId, moduleId } },
        create: { enrollmentId, moduleId, seconds },
        update: { seconds },
      });
    const rated = () =>
      base.teacher.agent.put('/api/timesheet/rate').send({ hourlyRateAr: 12_000 }).expect(200);
    return { ...base, student, enrollmentId, detail, complete, worked, rated, learn };
  }

  it('facture le temps passé au tarif du module, qu’il dépasse ou non l’estimation', async () => {
    const t = await followed();
    await t.rated();
    const estimate = { totalMinutes: 90, totalAr: 18_000, completed: false };
    expect((await t.detail()).billing).toEqual({
      ...estimate,
      doneMinutes: 0,
      billedSeconds: 0,
      billedAr: 0,
      paidAr: 0,
      lateAr: 0,
    });
    // Terminer une leçon ne coûte rien en soi : c'est le temps qui compte.
    await t.complete();
    expect((await t.detail()).billing).toMatchObject({ doneMinutes: 55, billedAr: 0 });

    await t.worked(t.course.moduleId, 1800);
    const expected = { ...estimate, billedSeconds: 1800, billedAr: 6000, lateAr: 6000 };
    expect((await t.detail()).billing).toMatchObject(expected);
    // Deux heures sur le second module, à son propre tarif : plus que les 90 minutes prévues.
    await t.teacher.agent.patch(`/api/studio/modules/${t.second}`).send(rate(30_000)).expect(200);
    await t.worked(t.second, 7200);
    const over = { totalAr: 27_000, billedSeconds: 9000, billedAr: 66_000, lateAr: 66_000 };
    expect((await t.detail()).billing).toMatchObject(over);
    // La même chose partout, pour l'apprenant comme pour le formateur.
    const reader = (await t.student.agent.get(t.learn)).body;
    expect(reader.billing).toMatchObject(over);
    expect((await t.student.agent.get('/api/me/enrollments')).body.items[0].billing).toEqual(
      reader.billing,
    );
    expect((await t.teacher.agent.get('/api/learners')).body.items[0].billing).toEqual(
      reader.billing,
    );
    for (const person of [t.student, t.teacher]) {
      const room = await person.agent.get(`/api/calls/${t.enrollmentId}/course`).expect(200);
      expect(room.body.billing).toEqual(reader.billing);
    }
  });

  it('compte la séance en cours jusqu’à maintenant', async () => {
    const t = await followed();
    await t.rated();
    await t.worked(t.course.moduleId, 60);
    await db.studySession.create({
      data: {
        enrollmentId: t.enrollmentId,
        moduleId: t.course.moduleId,
        startedAt: new Date(Date.now() - 200_000),
        lastSeenAt: new Date(Date.now() - 60_000),
      },
    });
    const { billedSeconds } = (await t.detail()).billing;
    expect(billedSeconds).toBeGreaterThanOrEqual(120);
    expect(billedSeconds).toBeLessThanOrEqual(123);
  });

  it('fige le montant à la fin : les révisions ne sont pas facturées', async () => {
    const t = await followed();
    await t.rated();
    await t.worked(t.course.moduleId, 600);
    await db.studySession.create({
      data: {
        enrollmentId: t.enrollmentId,
        moduleId: t.second,
        startedAt: new Date(Date.now() - 120_000),
        lastSeenAt: new Date(Date.now() - 30_000),
      },
    });
    await db.lessonProgress.createMany({
      data: (await db.lesson.findMany())
        .filter((lesson) => lesson.id !== t.course.readingId)
        .map((lesson) => ({ enrollmentId: t.enrollmentId, lessonId: lesson.id })),
    });
    await t.complete();
    const final = (await t.detail()).billing;
    expect(final.completed).toBe(true);
    // 600 s déjà comptées, plus les 30 s de la séance en cours sur le second module.
    expect(final.billedSeconds).toBeGreaterThanOrEqual(630);
    expect(final.billedSeconds).toBeLessThanOrEqual(633);

    await t.worked(t.course.moduleId, 5000);
    await t.student.agent
      .post(`${t.learn}/session`)
      .send({ lessonId: t.course.readingId, resume: true })
      .expect(200);
    expect((await t.detail()).billing).toMatchObject({
      billedSeconds: final.billedSeconds,
      billedAr: final.billedAr,
    });
  });

  it('reste « Non défini » quand un module travaillé n’a aucun tarif', async () => {
    const t = await followed();
    await t.worked(t.course.moduleId, 600);
    expect((await t.detail()).billing).toMatchObject({ billedAr: null, totalAr: null });
    // Le module sans tarif n'est pas encore commencé : le montant facturé est connu.
    await t.teacher.agent
      .patch(`/api/studio/modules/${t.course.moduleId}`)
      .send(rate(12_000))
      .expect(200);
    expect((await t.detail()).billing).toMatchObject({ billedAr: 2000, totalAr: null });
  });

  it('n’est donné qu’à un apprenant inscrit', async () => {
    const t = await followed();
    expect((await t.teacher.agent.get(`/api/courses/${t.course.slug}`)).body).toMatchObject({
      billing: null,
      studySeconds: null,
    });
    expect((await t.detail()).billing).not.toBeNull();
    expect((await request(app).get(`/api/courses/${t.course.slug}`)).body.billing).toBeNull();
  });

  it('donne le prix de l’heure sous le total, en moyenne si les tarifs diffèrent', async () => {
    const { teacher, second, detail } = await scenario();
    expect((await detail()).estimatedHourly).toBeNull();
    await teacher.agent.put('/api/timesheet/rate').send({ hourlyRateAr: 12_000 }).expect(200);
    expect((await detail()).estimatedHourly).toEqual({ rateAr: 12_000, average: false });
    await teacher.agent.patch(`/api/studio/modules/${second}`).send(rate(30_000)).expect(200);
    // 60 min à 12 000 et 30 min à 30 000 : 27 000 Ar pour 1 h 30.
    expect((await detail()).estimatedHourly).toEqual({ rateAr: 18_000, average: true });
  });
});

describe('mes formations', () => {
  it('filtre, trie et découpe en pages', async () => {
    const teacher = await signIn('INSTRUCTOR');
    const student = await signIn('STUDENT');
    const courses = [];
    for (const title of ['Zoologie', 'Algèbre', 'Botanique']) {
      const course = await publishCourse(teacher.agent, title);
      await student.agent.post(`/api/courses/${course.slug}/enroll`).expect(201);
      courses.push(course);
    }
    const [zoology, algebra] = courses;
    await student.agent
      .post(`/api/learn/${algebra!.slug}/lessons/${algebra!.readingId}/complete`)
      .expect(200);
    await db.course.update({ where: { id: zoology!.id }, data: { level: 'EXPERT' } });

    const page = async (query = '') =>
      (await student.agent.get(`/api/me/enrollments?${query}`).expect(200)).body;
    const titles = async (query: string) =>
      (await page(query)).items.map((item: { course: { title: string } }) => item.course.title);

    const first = await page('pageSize=2');
    expect(first).toMatchObject({
      total: 3,
      page: 1,
      counts: { all: 3, active: 1, todo: 2, done: 0, certificates: 0 },
      categories: [{ slug: 'informatique', name: 'Informatique' }],
      resume: { course: { title: 'Algèbre' }, nextLessonTitle: 'Quiz' },
    });
    expect(await titles('pageSize=2')).toEqual(['Botanique', 'Algèbre']);
    expect(await titles('pageSize=2&page=2')).toEqual(['Zoologie']);
    expect(await titles('sort=title')).toEqual(['Algèbre', 'Botanique', 'Zoologie']);
    expect((await titles('sort=progress'))[0]).toBe('Algèbre');
    expect(await titles('q=algebre')).toEqual(['Algèbre']);
    expect(await titles('status=active')).toEqual(['Algèbre']);
    expect(await titles('status=todo&level=EXPERT')).toEqual(['Zoologie']);
    expect(await titles('category=inconnu')).toEqual([]);
    // Les comptes portent sur toutes les inscriptions, quels que soient les filtres.
    expect((await page('status=done')).counts.all).toBe(3);
    await student.agent.get('/api/me/enrollments?status=autre').expect(400);
    await student.agent.get('/api/me/enrollments?pageSize=1000').expect(400);
  });
});
