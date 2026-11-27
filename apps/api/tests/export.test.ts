import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { importCatalogue } from '../src/seed/catalogue.js';
import { app, db, publishCourse, resetDatabase, signIn } from './helpers.js';

beforeEach(resetDatabase);
afterAll(() => db.$disconnect());

/** Récupère la réponse binaire telle quelle. */
const binary = (res: request.Response, done: (error: Error | null, body: Buffer) => void) => {
  const chunks: Buffer[] = [];
  res.on('data', (chunk: Buffer) => chunks.push(chunk));
  res.on('end', () => done(null, Buffer.concat(chunks)));
};

describe('téléchargement en PDF', () => {
  it('n’est ouvert qu’après la fin de la formation', async () => {
    const teacher = await signIn('INSTRUCTOR');
    const student = await signIn('STUDENT');
    const course = await publishCourse(teacher.agent);
    const url = `/api/courses/${course.slug}/pdf`;

    await request(app).get(url).expect(401);
    await student.agent.get(url).expect(403);
    await student.agent.post(`/api/courses/${course.slug}/enroll`).expect(201);
    await student.agent.post(`/api/learn/${course.slug}/lessons/${course.readingId}/complete`);
    await student.agent.get(url).expect(403);

    await db.enrollment.updateMany({ data: { completedAt: new Date() } });
    const response = await student.agent.get(url).buffer(true).parse(binary).expect(200);
    expect(response.headers['content-type']).toBe('application/pdf');
    expect(response.headers['content-disposition']).toContain(`${course.slug}.pdf`);
    expect((response.body as Buffer).subarray(0, 5).toString()).toBe('%PDF-');
  });

  it('est disponible pour le formateur du cours, pas pour un autre', async () => {
    const teacher = await signIn('INSTRUCTOR');
    const other = await signIn('INSTRUCTOR', 'autre@test.local');
    const course = await publishCourse(teacher.agent);
    await other.agent.get(`/api/courses/${course.slug}/pdf`).expect(403);
    await teacher.agent.get(`/api/courses/${course.slug}/pdf`).expect(200);
    await teacher.agent.get('/api/courses/inconnue/pdf').expect(404);
  });

  it('met en page chacune des formations du catalogue', async () => {
    const teacher = await signIn('INSTRUCTOR');
    await importCatalogue(db, teacher.id);
    for (const { slug } of await db.course.findMany({ select: { slug: true } })) {
      const response = await teacher.agent
        .get(`/api/courses/${slug}/pdf`)
        .buffer(true)
        .parse(binary)
        .expect(200);
      const pages = (response.body as Buffer).toString('latin1').match(/\/Type \/Page\b/g)!.length;
      // Couverture, présentation, sommaire et au moins un feuillet par chapitre.
      expect(pages, slug).toBeGreaterThanOrEqual(8);
      expect(pages, slug).toBeLessThan(90);
    }
  }, 60_000);
});
