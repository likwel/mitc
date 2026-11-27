import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { app, db, publishCourse, resetDatabase, signIn } from './helpers.js';

beforeEach(resetDatabase);
afterAll(() => db.$disconnect());

async function scenario() {
  const teacher = await signIn('INSTRUCTOR');
  const student = await signIn('STUDENT');
  const course = await publishCourse(teacher.agent);
  return { teacher, student, course, base: `/api/learn/${course.slug}/lessons` };
}

/** Réponses au quiz : les `good` premières questions sont justes. */
async function answers(quizId: number, good: number) {
  const questions = await db.question.findMany({
    where: { lessonId: quizId },
    orderBy: { position: 'asc' },
    include: { choices: true },
  });
  return Object.fromEntries(
    questions.map((question, index) => [
      question.id,
      question.choices.find((c) => c.isCorrect === index < good)!.id,
    ]),
  );
}

describe('catalogue', () => {
  it('cherche sans tenir compte des accents et ignore les jokers SQL', async () => {
    const { teacher } = await scenario();
    await publishCourse(teacher.agent, 'Développement avancé');

    const found = await request(app).get('/api/courses?q=developpement').expect(200);
    expect(found.body.total).toBe(1);
    const wildcard = await request(app).get('/api/courses?q=%25').expect(200);
    expect(wildcard.body.total).toBe(0);
  });

  it('cache un brouillon au public', async () => {
    const { teacher, student, course } = await scenario();
    await teacher.agent.patch(`/api/studio/courses/${course.id}`).send({ published: false });

    await request(app).get(`/api/courses/${course.slug}`).expect(404);
    await student.agent.post(`/api/courses/${course.slug}/enroll`).expect(404);
    await teacher.agent.get(`/api/courses/${course.slug}`).expect(200);
    expect((await request(app).get('/api/courses')).body.total).toBe(0);
  });
  it('trie par titre, niveau, durée et prix de l’heure', async () => {
    const { teacher } = await scenario();
    const other = await publishCourse(teacher.agent, 'Analyse avancée');
    const free = await publishCourse(teacher.agent, 'Zoologie');
    const first = await db.course.findFirstOrThrow({ orderBy: { id: 'asc' } });
    // « Formation de test » : 18 000 Ar/h ; « Analyse avancée » : 6 000 Ar/h ;
    // « Zoologie » : un tarif, mais masqué dans les listes.
    const rate = async (courseId: number, hourlyRateAr: number, showPriceInLists = true) => {
      await db.module.updateMany({ where: { courseId }, data: { hourlyRateAr } });
      await db.course.update({ where: { id: courseId }, data: { showPriceInLists } });
    };
    await rate(first.id, 18_000);
    await rate(other.id, 6000);
    await rate(free.id, 1000, false);
    await db.course.update({ where: { id: other.id }, data: { level: 'EXPERT' } });
    await db.lesson.update({ where: { id: other.readingId }, data: { durationMinutes: 65 } });
    await db.lesson.update({ where: { id: free.readingId }, data: { durationMinutes: 1 } });

    const titles = async (query: string) =>
      (await request(app).get(`/api/courses?${query}`).expect(200)).body.items.map(
        (course: { title: string }) => course.title,
      );
    expect(await titles('sort=title')).toEqual([
      'Analyse avancée',
      'Formation de test',
      'Zoologie',
    ]);
    expect((await titles('sort=level')).at(-1)).toBe('Analyse avancée');
    // Sans prix affiché : toujours à la fin, pour ne rien laisser deviner.
    expect(await titles('sort=price_asc')).toEqual([
      'Analyse avancée',
      'Formation de test',
      'Zoologie',
    ]);
    expect(await titles('sort=price_desc')).toEqual([
      'Formation de test',
      'Analyse avancée',
      'Zoologie',
    ]);
    expect(await titles('sort=duration_asc')).toEqual([
      'Zoologie',
      'Formation de test',
      'Analyse avancée',
    ]);
    expect(await titles('sort=duration_desc&pageSize=2&page=2')).toEqual(['Zoologie']);
    expect(await titles('sort=price_asc&q=zoo')).toEqual(['Zoologie']);
    await request(app).get('/api/courses?sort=autre').expect(400);
  });
});

describe('inscription et leçons', () => {
  it('exige une connexion puis une inscription', async () => {
    const { student, course, base } = await scenario();
    await request(app).post(`/api/courses/${course.slug}/enroll`).expect(401);
    await student.agent.get(`${base}/${course.readingId}`).expect(403);
    await student.agent.post(`${base}/${course.readingId}/complete`).expect(403);
  });

  it('inscrit une seule fois, même si la demande est répétée', async () => {
    const { student, course } = await scenario();
    const [a, b] = await Promise.all([
      student.agent.post(`/api/courses/${course.slug}/enroll`),
      student.agent.post(`/api/courses/${course.slug}/enroll`),
    ]);
    expect([a.status, b.status].sort()).toEqual([200, 201]);
    const detail = await request(app).get(`/api/courses/${course.slug}`).expect(200);
    expect(detail.body.enrollmentCount).toBe(1);
  });

  it('refuse une leçon appartenant à une autre formation', async () => {
    const { teacher, student, course } = await scenario();
    const other = await publishCourse(teacher.agent, 'Autre formation');
    await student.agent.post(`/api/courses/${course.slug}/enroll`).expect(201);
    await student.agent.get(`/api/learn/${course.slug}/lessons/${other.readingId}`).expect(404);
  });

  it('n’envoie jamais les bonnes réponses avec le quiz', async () => {
    const { student, course, base } = await scenario();
    await student.agent.post(`/api/courses/${course.slug}/enroll`);
    const lesson = await student.agent.get(`${base}/${course.quizId}`).expect(200);
    expect(lesson.body.questions).toHaveLength(3);
    expect(JSON.stringify(lesson.body)).not.toMatch(/isCorrect|Explication/);
  });

  it('corrige le quiz et ne révèle les réponses qu’en cas de réussite', async () => {
    const { student, course, base } = await scenario();
    await student.agent.post(`/api/courses/${course.slug}/enroll`);
    const url = `${base}/${course.quizId}`;

    await student.agent.post(`${url}/complete`).expect(409);
    await student.agent.post(`${url}/quiz`).send({ answers: {} }).expect(400);

    const failed = await student.agent
      .post(`${url}/quiz`)
      .send({ answers: await answers(course.quizId, 2) })
      .expect(200);
    expect(failed.body).toMatchObject({ score: 67, passed: false });
    expect(failed.body.corrections[0]).toMatchObject({ correctChoiceId: null, explanation: null });
    expect(failed.body.state.completedLessons).toBe(0);

    const passed = await student.agent
      .post(`${url}/quiz`)
      .send({ answers: await answers(course.quizId, 3) })
      .expect(200);
    expect(passed.body).toMatchObject({ score: 100, passed: true });
    expect(passed.body.corrections[0].explanation).toBe('Explication 1');
    expect(passed.body.state.percent).toBe(50);
  });

  it('délivre un certificat vérifiable quand tout est terminé', async () => {
    const { student, course, base } = await scenario();
    await student.agent.post(`/api/courses/${course.slug}/enroll`);
    // Les deux dernières leçons validées en même temps.
    const [read, quiz] = await Promise.all([
      student.agent.post(`${base}/${course.readingId}/complete`),
      student.agent
        .post(`${base}/${course.quizId}/quiz`)
        .send({ answers: await answers(course.quizId, 3) }),
    ]);
    expect([read.status, quiz.status]).toEqual([200, 200]);

    const mine = await student.agent.get('/api/me/enrollments').expect(200);
    const { certificateCode, percent } = mine.body.items[0].state;
    expect(percent).toBe(100);
    const proof = await request(app).get(`/api/certificates/${certificateCode}`).expect(200);
    expect(proof.body.learnerName).toBe('Compte STUDENT');
    expect(JSON.stringify(proof.body)).not.toContain('@test.local');
    await request(app).get('/api/certificates/INCONNU').expect(404);
  });

  it('délivre le certificat quand la seule leçon restante est supprimée', async () => {
    const { teacher, student, course, base } = await scenario();
    await student.agent.post(`/api/courses/${course.slug}/enroll`);
    await student.agent.post(`${base}/${course.readingId}/complete`).expect(200);
    await teacher.agent.delete(`/api/studio/lessons/${course.quizId}`).expect(200);

    const outline = await student.agent.get(`/api/learn/${course.slug}`).expect(200);
    expect(outline.body.state.certificateCode).toMatch(/^[0-9A-F]{16}$/);
  });
});

describe('avis', () => {
  it('réserve les avis aux inscrits et garde une moyenne juste', async () => {
    const { student, course } = await scenario();
    const url = `/api/courses/${course.slug}/review`;
    await student.agent.put(url).send({ rating: 5 }).expect(403);

    await student.agent.post(`/api/courses/${course.slug}/enroll`);
    await student.agent.put(url).send({ rating: 6 }).expect(400);
    await student.agent.put(url).send({ rating: 2 }).expect(200);
    const updated = await student.agent.put(url).send({ rating: 4, comment: 'Bien' }).expect(200);
    expect(updated.body).toMatchObject({ ratingAvg: 4, ratingCount: 1 });
    expect(updated.body.myReview.comment).toBe('Bien');
  });
});
