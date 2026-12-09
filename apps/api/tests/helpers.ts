import type { Role } from '@formeo/shared';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { db } from '../src/db.js';

export const app = createApp();
export { db };

export async function resetDatabase() {
  await db.$executeRawUnsafe(
    'TRUNCATE users, categories, courses, modules, lessons, questions, choices, enrollments, lesson_progress, quiz_attempts, reviews, time_entries, payment_statements, study_sessions, study_steps, notifications, chapter_times, folders, folder_courses, folder_invitations, user_avatars, learner_payments, course_notes, work_positions, study_corrections RESTART IDENTITY CASCADE',
  );
}

/** Un navigateur simulé, connecté avec un nouveau compte du rôle demandé. */
export async function signIn(role: Role = 'STUDENT', email = `${role.toLowerCase()}@test.local`) {
  const agent = request.agent(app);
  const response = await agent
    .post('/api/auth/register')
    .send({ name: `Compte ${role}`, email, password: 'motdepasse1' })
    .expect(201);
  const id: number = response.body.user.id;
  if (role !== 'STUDENT') await db.user.update({ where: { id }, data: { role } });
  return { agent, id };
}

type Agent = Awaited<ReturnType<typeof signIn>>['agent'];

/** Formation publiée avec une lecture puis un quiz de trois questions. */
export async function publishCourse(teacher: Agent, title = 'Formation de test') {
  const category = await db.category.upsert({
    where: { slug: 'informatique' },
    create: { slug: 'informatique', name: 'Informatique' },
    update: {},
  });
  const course = (
    await teacher
      .post('/api/studio/courses')
      .send({
        title,
        subtitle: 'Un sous-titre assez long',
        categoryId: category.id,
        level: 'BEGINNER',
      })
      .expect(201)
  ).body;
  const withModule = (
    await teacher
      .post(`/api/studio/courses/${course.id}/modules`)
      .send({ title: 'Module 1' })
      .expect(201)
  ).body;
  const moduleId: number = withModule.modules[0].id;
  const reading = (
    await teacher
      .post(`/api/studio/modules/${moduleId}/lessons`)
      .send({ title: 'Lecture', type: 'READING', durationMinutes: 5, content: 'Bonjour' })
      .expect(201)
  ).body;
  const quiz = (
    await teacher
      .post(`/api/studio/modules/${moduleId}/lessons`)
      .send({
        title: 'Quiz',
        type: 'QUIZ',
        durationMinutes: 5,
        questions: [1, 2, 3].map((n) => ({
          prompt: `Question ${n}`,
          explanation: `Explication ${n}`,
          choices: [
            { label: 'Bonne', isCorrect: true },
            { label: 'Mauvaise', isCorrect: false },
          ],
        })),
      })
      .expect(201)
  ).body;
  await teacher
    .patch(`/api/studio/courses/${course.id}`)
    .send({ description: 'Description', published: true })
    .expect(200);

  return {
    id: course.id as number,
    slug: course.slug as string,
    moduleId,
    readingId: reading.id as number,
    quizId: quiz.id as number,
  };
}
