import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import * as rooms from '../src/features/calls/rooms.js';
import { app, db, publishCourse, resetDatabase, signIn } from './helpers.js';

beforeEach(resetDatabase);
afterAll(() => db.$disconnect());

async function scenario() {
  const teacher = await signIn('INSTRUCTOR');
  const student = await signIn('STUDENT');
  const mate = await signIn('STUDENT', 'camarade@test.local');
  const course = await publishCourse(teacher.agent);
  for (const learner of [student, mate]) {
    await learner.agent.post(`/api/courses/${course.slug}/enroll`).expect(201);
  }
  const outline = await student.agent.get(`/api/learn/${course.slug}`).expect(200);
  const enrollmentId: number = outline.body.enrollmentId;
  return { teacher, student, mate, course, enrollmentId };
}

const profile = (id: number) => `/api/users/${id}/profile`;
const join = (courseId: number, userId: number) =>
  rooms.join(
    courseId,
    { userId, name: `Personne ${userId}`, avatarUrl: null, role: 'LEARNER' },
    { send: () => {}, close: () => {} },
  );

describe('profil visité', () => {
  it('montre à tous un formateur et ses formations publiées, sans adresse e-mail', async () => {
    const { teacher, course } = await scenario();
    const draft = await publishCourse(teacher.agent, 'Brouillon');
    await db.course.update({ where: { id: draft.id }, data: { published: false } });
    const seen = await request(app).get(profile(teacher.id)).expect(200);
    expect(seen.body).toMatchObject({ name: 'Compte INSTRUCTOR', role: 'INSTRUCTOR' });
    expect(seen.body.courses).toEqual([
      expect.objectContaining({ slug: course.slug, relation: 'teaches', percent: null }),
    ]);
    expect(JSON.stringify(seen.body)).not.toContain('@test.local');
    // Lui-même voit aussi ses brouillons.
    const own = await teacher.agent.get(profile(teacher.id)).expect(200);
    expect(own.body.courses).toHaveLength(2);
  });

  it('montre un apprenant à son formateur, avec son avancement', async () => {
    const { teacher, student, course } = await scenario();
    await student.agent
      .post(`/api/learn/${course.slug}/lessons/${course.readingId}/complete`)
      .expect(200);
    const seen = await teacher.agent.get(profile(student.id)).expect(200);
    expect(seen.body.courses).toEqual([
      expect.objectContaining({ slug: course.slug, relation: 'follows', percent: 50 }),
    ]);
    expect(JSON.stringify(seen.body)).not.toContain('@test.local');
  });

  it('ne montre au formateur que les formations qu’il enseigne', async () => {
    const { teacher, student, course } = await scenario();
    const other = await signIn('INSTRUCTOR', 'autre@test.local');
    const elsewhere = await publishCourse(other.agent, 'Ailleurs');
    await student.agent.post(`/api/courses/${elsewhere.slug}/enroll`).expect(201);
    const seen = await teacher.agent.get(profile(student.id)).expect(200);
    expect(seen.body.courses.map((c: { slug: string }) => c.slug)).toEqual([course.slug]);
    const admin = await signIn('ADMIN');
    const full = await admin.agent.get(profile(student.id)).expect(200);
    expect(full.body.courses).toHaveLength(2);
  });

  it('cache un apprenant aux inconnus, et à ses camarades hors d’une séance commune', async () => {
    const { student, mate, course } = await scenario();
    await request(app).get(profile(student.id)).expect(404);
    const stranger = await signIn('INSTRUCTOR', 'inconnu@test.local');
    await stranger.agent.get(profile(student.id)).expect(404);
    await mate.agent.get(profile(student.id)).expect(404);
    await mate.agent.get(profile(999_999)).expect(404);

    const first = join(course.id, student.id);
    const second = join(course.id, mate.id);
    // En attente d'admission : pas encore réunis.
    await mate.agent.get(profile(student.id)).expect(404);
    rooms.admit(course.id, mate.id);
    const seen = await mate.agent.get(profile(student.id)).expect(200);
    expect(seen.body.courses).toEqual([
      expect.objectContaining({ slug: course.slug, percent: null }),
    ]);
    first(true);
    second(true);
  });
});

describe('reprise de la salle de cours', () => {
  it('retient la leçon et la hauteur de chacun', async () => {
    const { teacher, student, course, enrollmentId } = await scenario();
    const path = `/api/calls/${enrollmentId}/position`;
    expect((await student.agent.get(path).expect(200)).body).toEqual({ position: null });
    await student.agent.put(path).send({ lessonId: course.quizId, ratio: 0.4 }).expect(204);
    const mine = { position: { lessonId: course.quizId, ratio: 0.4 } };
    expect((await student.agent.get(path)).body).toEqual(mine);
    // Le formateur reprend là où l'apprenant a travaillé en dernier…
    expect((await teacher.agent.get(path)).body).toEqual(mine);
    await teacher.agent.put(path).send({ lessonId: course.readingId, ratio: 0.9 }).expect(204);
    expect((await teacher.agent.get(path)).body.position.lessonId).toBe(course.readingId);
    // … mais ses lectures ne déplacent pas l'apprenant.
    expect((await student.agent.get(path)).body).toEqual(mine);
  });

  it('garde la hauteur quand le lecteur rouvre la même leçon', async () => {
    const { student, course, enrollmentId } = await scenario();
    const path = `/api/calls/${enrollmentId}/position`;
    await student.agent.put(path).send({ lessonId: course.quizId, ratio: 0.4 }).expect(204);
    await student.agent.put(path).send({ lessonId: course.quizId }).expect(204);
    expect((await student.agent.get(path)).body.position.ratio).toBe(0.4);
    await student.agent.put(path).send({ lessonId: course.readingId }).expect(204);
    expect((await student.agent.get(path)).body.position).toEqual({
      lessonId: course.readingId,
      ratio: 0,
    });
  });

  it('reprend à la dernière leçon chronométrée avant tout enregistrement', async () => {
    const { teacher, student, course, enrollmentId } = await scenario();
    await student.agent
      .post(`/api/learn/${course.slug}/session`)
      .send({ lessonId: course.quizId })
      .expect(200);
    const seen = await teacher.agent.get(`/api/calls/${enrollmentId}/position`).expect(200);
    expect(seen.body.position).toEqual({ lessonId: course.quizId, ratio: 0 });
  });

  it('refuse les autres comptes et les leçons d’une autre formation', async () => {
    const { teacher, student, mate, enrollmentId } = await scenario();
    const path = `/api/calls/${enrollmentId}/position`;
    await mate.agent.get(path).expect(404);
    await mate.agent.put(path).send({ lessonId: 1 }).expect(404);
    const other = await publishCourse(teacher.agent, 'Autre');
    await student.agent.put(path).send({ lessonId: other.readingId }).expect(404);
    await student.agent.put(path).send({ lessonId: other.readingId, ratio: 2 }).expect(400);
  });
});
