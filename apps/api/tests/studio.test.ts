import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { db, publishCourse, resetDatabase, signIn } from './helpers.js';

beforeEach(resetDatabase);
afterAll(() => db.$disconnect());

describe('studio', () => {
  it('est fermé aux apprenants', async () => {
    const { agent } = await signIn('STUDENT');
    await agent.get('/api/studio/courses').expect(403);
    await agent.post('/api/studio/courses').send({}).expect(403);
  });

  it('empêche un formateur de toucher aux cours d’un autre', async () => {
    const owner = await signIn('INSTRUCTOR', 'a@test.local');
    const intruder = await signIn('INSTRUCTOR', 'b@test.local');
    const course = await publishCourse(owner.agent);

    await intruder.agent.get(`/api/studio/courses/${course.id}`).expect(404);
    await intruder.agent
      .patch(`/api/studio/courses/${course.id}`)
      .send({ published: false })
      .expect(404);
    await intruder.agent.delete(`/api/studio/courses/${course.id}`).expect(404);
    await intruder.agent.get(`/api/studio/lessons/${course.quizId}`).expect(404);
    await intruder.agent.delete(`/api/studio/lessons/${course.readingId}`).expect(404);
    await intruder.agent.delete(`/api/studio/modules/${course.moduleId}`).expect(404);
    expect((await intruder.agent.get('/api/studio/courses')).body.items).toEqual([]);

    const admin = await signIn('ADMIN');
    await admin.agent.get(`/api/studio/courses/${course.id}`).expect(200);
  });

  it('ne publie pas une formation vide', async () => {
    const { agent } = await signIn('INSTRUCTOR');
    const category = await db.category.create({ data: { slug: 'data', name: 'Data' } });
    const body = {
      title: 'Brouillon',
      subtitle: 'Un sous-titre assez long',
      categoryId: category.id,
      level: 'BEGINNER',
    };
    const first = await agent.post('/api/studio/courses').send(body).expect(201);
    const second = await agent.post('/api/studio/courses').send(body).expect(201);
    expect([first.body.slug, second.body.slug]).toEqual(['brouillon', 'brouillon-2']);

    const refused = await agent
      .patch(`/api/studio/courses/${first.body.id}`)
      .send({ published: true })
      .expect(409);
    expect(refused.body.error.code).toBe('empty_course');
  });

  it('garde au moins une leçon dans une formation publiée', async () => {
    const { agent } = await signIn('INSTRUCTOR');
    const course = await publishCourse(agent);
    await agent.delete(`/api/studio/modules/${course.moduleId}`).expect(409);
    expect(await db.lesson.count()).toBe(2);
  });

  it('refuse un quiz à deux bonnes réponses et une vidéo sans adresse sûre', async () => {
    const { agent } = await signIn('INSTRUCTOR');
    const course = await publishCourse(agent);
    const url = `/api/studio/modules/${course.moduleId}/lessons`;
    const choices = [
      { label: 'A', isCorrect: true },
      { label: 'B', isCorrect: true },
    ];
    await agent
      .post(url)
      .send({
        title: 'Quiz',
        type: 'QUIZ',
        durationMinutes: 5,
        questions: [{ prompt: 'Alors ?', choices }],
      })
      .expect(400);
    await agent
      .post(url)
      .send({ title: 'Vidéo', type: 'VIDEO', durationMinutes: 5, videoUrl: 'javascript:alert(1)' })
      .expect(400);
  });

  it('réordonne les leçons', async () => {
    const { agent } = await signIn('INSTRUCTOR');
    const course = await publishCourse(agent);
    const moved = await agent
      .post(`/api/studio/lessons/${course.quizId}/move`)
      .send({ direction: 'up' })
      .expect(200);
    expect(moved.body.modules[0].lessons.map((l: { id: number }) => l.id)).toEqual([
      course.quizId,
      course.readingId,
    ]);
  });

  it('met à la corbeille sans effacer la progression, puis restaure', async () => {
    const teacher = await signIn('INSTRUCTOR');
    const student = await signIn('STUDENT');
    const course = await publishCourse(teacher.agent);
    await student.agent.post(`/api/courses/${course.slug}/enroll`).expect(201);
    await student.agent.post(`/api/learn/${course.slug}/lessons/${course.readingId}/complete`);
    const url = `/api/studio/courses/${course.id}`;

    await student.agent.delete(url).expect(403);
    await teacher.agent.delete(url).expect(204);
    await teacher.agent.get(url).expect(404);
    await teacher.agent.get(`/api/courses/${course.slug}`).expect(404);
    await student.agent.get(`/api/learn/${course.slug}`).expect(404);
    expect((await student.agent.get('/api/me/enrollments')).body.items).toEqual([]);
    expect((await teacher.agent.get('/api/studio/courses')).body.items).toEqual([]);
    const trash = await teacher.agent.get('/api/studio/courses?trash=1');
    expect(trash.body.items[0]).toMatchObject({ id: course.id, canRestore: true });

    const kept = await teacher.agent.delete(`${url}/permanent`).expect(409);
    expect(kept.body.error.code).toBe('has_enrollments');
    await teacher.agent.post(`${url}/restore`).expect(204);
    const outline = await student.agent.get(`/api/learn/${course.slug}`).expect(200);
    expect(outline.body.state.completedLessons).toBe(1);
  });

  it('efface définitivement seulement une formation sans inscrit, depuis la corbeille', async () => {
    const { agent } = await signIn('INSTRUCTOR');
    const course = await publishCourse(agent);
    const url = `/api/studio/courses/${course.id}`;
    await agent.delete(`${url}/permanent`).expect(404);
    await agent.delete(url).expect(204);
    await agent.delete(`${url}/permanent`).expect(204);
    expect(await db.course.count()).toBe(0);
  });

  it('suspend : plus de catalogue ni de contenu pour les apprenants', async () => {
    const teacher = await signIn('INSTRUCTOR');
    const student = await signIn('STUDENT');
    const other = await signIn('STUDENT', 'autre@test.local');
    const course = await publishCourse(teacher.agent);
    await student.agent.post(`/api/courses/${course.slug}/enroll`).expect(201);
    const url = `/api/studio/courses/${course.id}`;
    await teacher.agent.post(`${url}/suspend`).expect(200);

    expect((await other.agent.get('/api/courses')).body.total).toBe(0);
    await other.agent.get(`/api/courses/${course.slug}`).expect(404);
    await other.agent.post(`/api/courses/${course.slug}/enroll`).expect(404);
    for (const path of [
      `/api/learn/${course.slug}`,
      `/api/learn/${course.slug}/lessons/${course.readingId}`,
      `/api/courses/${course.slug}/pdf`,
    ]) {
      const refused = await student.agent.get(path).expect(403);
      expect(refused.body.error.code).toBe('course_suspended');
    }
    await student.agent.post(`/api/learn/${course.slug}/session`).expect(403);
    expect((await student.agent.get('/api/me/enrollments')).body.items[0].suspended).toBe(true);
    expect((await student.agent.get(`/api/courses/${course.slug}`)).body.suspended).toBe(true);
    // Le créateur garde l'accès pour corriger.
    await teacher.agent.get(url).expect(200);

    await teacher.agent.post(`${url}/reactivate`).expect(200);
    await student.agent.get(`/api/learn/${course.slug}`).expect(200);
  });

  it('réserve à l’administrateur la levée de ses suspensions et suppressions', async () => {
    const teacher = await signIn('INSTRUCTOR');
    const intruder = await signIn('INSTRUCTOR', 'autre@test.local');
    const admin = await signIn('ADMIN');
    const course = await publishCourse(teacher.agent);
    const url = `/api/studio/courses/${course.id}`;
    await intruder.agent.post(`${url}/suspend`).expect(404);
    await intruder.agent.delete(url).expect(404);

    await admin.agent.post(`${url}/suspend`).expect(200);
    const mine = await teacher.agent.get(url);
    expect(mine.body).toMatchObject({ suspended: true, canReactivate: false });
    await teacher.agent.post(`${url}/suspend`).expect(200);
    await teacher.agent.post(`${url}/reactivate`).expect(403);
    await admin.agent.post(`${url}/reactivate`).expect(200);

    await admin.agent.delete(url).expect(204);
    await teacher.agent.post(`${url}/restore`).expect(403);
    await teacher.agent.delete(`${url}/permanent`).expect(403);
    await admin.agent.post(`${url}/restore`).expect(204);
  });
});

describe('administration', () => {
  it('est réservée aux administrateurs, qui ne changent pas leur propre rôle', async () => {
    const teacher = await signIn('INSTRUCTOR');
    await teacher.agent.get('/api/admin/users').expect(403);

    const admin = await signIn('ADMIN');
    const student = await signIn('STUDENT');
    await admin.agent
      .patch(`/api/admin/users/${admin.id}/role`)
      .send({ role: 'STUDENT' })
      .expect(409);
    await admin.agent
      .patch(`/api/admin/users/${student.id}/role`)
      .send({ role: 'INSTRUCTOR' })
      .expect(200);
    // Pris en compte sans reconnexion.
    await student.agent.get('/api/studio/courses').expect(200);
  });
});
