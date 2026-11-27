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
    const { teacher, course, second, detail } = await scenario();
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

  it('masque le prix dans les listes tant que le créateur ne le demande pas', async () => {
    const { teacher, course, studio, detail, card } = await scenario();
    await teacher.agent.put('/api/timesheet/rate').send({ hourlyRateAr: 12_000 }).expect(200);
    expect((await card()).price).toBeNull();
    expect((await detail()).price.totalAr).toBe(18_000);
    // Le studio le montre toujours à son propriétaire.
    const own = (await teacher.agent.get('/api/studio/courses')).body.items[0];
    expect(own).toMatchObject({ showPriceInLists: false, price: { totalAr: 18_000 } });

    await teacher.agent.patch(studio).send({ showPriceInLists: true }).expect(200);
    expect((await card()).price).toMatchObject({ hourlyMinAr: 12_000 });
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
