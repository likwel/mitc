import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { app, db, publishCourse, resetDatabase, signIn } from './helpers.js';

beforeEach(resetDatabase);
afterAll(() => db.$disconnect());

async function scenario() {
  const teacher = await signIn('INSTRUCTOR');
  const course = await publishCourse(teacher.agent);
  return { teacher, course, enroll: `/api/courses/${course.slug}/enroll` };
}

describe('formations réservées aux apprenants', () => {
  it.each(['INSTRUCTOR', 'ADMIN'] as const)('refuse à un compte %s de suivre', async (role) => {
    const { course, enroll } = await scenario();
    const other = await signIn(role, 'autre@test.local');
    const base = `/api/learn/${course.slug}`;
    const attempts = [
      other.agent.post(enroll),
      other.agent.put(`/api/courses/${course.slug}/review`).send({ rating: 5 }),
      other.agent.get('/api/me/enrollments'),
      other.agent.get(base),
      other.agent.get(`${base}/lessons/${course.readingId}`),
      other.agent.post(`${base}/lessons/${course.readingId}/complete`),
      other.agent.post(`${base}/lessons/${course.quizId}/quiz`).send({ answers: {} }),
      other.agent.get(`${base}/session`),
      other.agent.post(`${base}/session`),
      other.agent.post(`${base}/session/stop`),
      other.agent.get(`${base}/timing`),
    ];
    for (const attempt of attempts) {
      const response = await attempt.expect(403);
      expect(response.body.error.code).toBe('learners_only');
    }
    expect(await db.enrollment.count()).toBe(0);
    expect(await db.studySession.count()).toBe(0);
  });

  it('ferme une ancienne inscription dès que le compte n’est plus apprenant', async () => {
    const { teacher, course, enroll } = await scenario();
    const student = await signIn('STUDENT');
    await student.agent.post(enroll).expect(201);
    const { enrollmentId } = (await student.agent.get(`/api/learn/${course.slug}`)).body;
    expect((await teacher.agent.get('/api/learners')).body.items).toHaveLength(1);
    await db.enrollment.updateMany({ data: { completedAt: new Date() } });

    await db.user.update({ where: { id: student.id }, data: { role: 'INSTRUCTOR' } });
    await student.agent.get(`/api/learn/${course.slug}`).expect(403);
    await student.agent.get(`/api/calls/${enrollmentId}`).expect(403);
    await student.agent.get(`/api/courses/${course.slug}/pdf`).expect(403);
    const detail = await student.agent.get(`/api/courses/${course.slug}`).expect(200);
    expect(detail.body.enrollment).toBeNull();
    // Le formateur ne la suit plus et ne peut plus l'appeler.
    expect((await teacher.agent.get('/api/learners')).body.items).toEqual([]);
    await teacher.agent.get(`/api/calls/${enrollmentId}`).expect(404);
    await teacher.agent.get(`/api/learners/${enrollmentId}/timing`).expect(404);
    // Rien n'est effacé : redevenu apprenant, le compte retrouve sa formation.
    await db.user.update({ where: { id: student.id }, data: { role: 'STUDENT' } });
    await student.agent.get(`/api/learn/${course.slug}`).expect(200);
  });

  it('laisse la fiche lisible à tous, et demande de se connecter aux visiteurs', async () => {
    const { teacher, course, enroll } = await scenario();
    await request(app).get(`/api/courses/${course.slug}`).expect(200);
    await teacher.agent.get(`/api/courses/${course.slug}`).expect(200);
    await request(app).post(enroll).expect(401);
  });
});
