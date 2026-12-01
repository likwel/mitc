import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { app, db, publishCourse, resetDatabase, signIn } from './helpers.js';

beforeEach(resetDatabase);
afterAll(() => db.$disconnect());

/** Un PNG d'un pixel. */
const PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const profile = (patch = {}) => ({
  name: 'Hery Rakoto',
  headline: 'Développeur',
  email: 'student@test.local',
  ...patch,
});

describe('paramètres du compte', () => {
  it('modifie le nom et la présentation, et demande le mot de passe pour l’adresse', async () => {
    const { agent } = await signIn('STUDENT');
    const saved = await agent.patch('/api/me/profile').send(profile()).expect(200);
    expect(saved.body.user).toMatchObject({ name: 'Hery Rakoto', headline: 'Développeur' });
    await agent
      .patch('/api/me/profile')
      .send(profile({ name: 'H' }))
      .expect(400);

    const moved = profile({ email: 'neuf@test.local' });
    const refused = await agent.patch('/api/me/profile').send(moved).expect(400);
    expect(refused.body.error.fields.currentPassword).toMatch(/incorrect/);
    await agent
      .patch('/api/me/profile')
      .send({ ...moved, currentPassword: 'faux' })
      .expect(400);
    await agent
      .patch('/api/me/profile')
      .send({ ...moved, currentPassword: 'motdepasse1' })
      .expect(200);
    await request(app)
      .post('/api/auth/login')
      .send({ email: 'neuf@test.local', password: 'motdepasse1' })
      .expect(200);
  });

  it('refuse l’adresse d’un autre compte, et le rôle ne se change pas ici', async () => {
    await signIn('STUDENT', 'pris@test.local');
    const { agent, id } = await signIn('STUDENT');
    const taken = await agent
      .patch('/api/me/profile')
      .send(profile({ email: 'pris@test.local', currentPassword: 'motdepasse1' }))
      .expect(409);
    expect(taken.body.error.code).toBe('email_taken');
    await agent
      .patch('/api/me/profile')
      .send({ ...profile(), role: 'ADMIN' })
      .expect(200);
    expect((await db.user.findUniqueOrThrow({ where: { id } })).role).toBe('STUDENT');
    await request(app).patch('/api/me/profile').send(profile()).expect(401);
  });

  it('change le mot de passe et ferme les autres connexions', async () => {
    const { agent } = await signIn('STUDENT');
    const elsewhere = request.agent(app);
    const login = (password: string) =>
      elsewhere.post('/api/auth/login').send({ email: 'student@test.local', password });
    await login('motdepasse1').expect(200);
    const change = (currentPassword: string, newPassword: string) =>
      agent.put('/api/me/password').send({ currentPassword, newPassword });

    await change('faux', 'unautremotdepasse').expect(400);
    await change('motdepasse1', 'court').expect(400);
    await change('motdepasse1', 'unautremotdepasse').expect(204);
    // Ici, la connexion continue ; ailleurs, elle est fermée.
    expect((await agent.get('/api/auth/me')).body.user).not.toBeNull();
    expect((await elsewhere.get('/api/auth/me')).body.user).toBeNull();
    await login('motdepasse1').expect(401);
    await login('unautremotdepasse').expect(200);
    expect((await elsewhere.get('/api/auth/me')).body.user).not.toBeNull();
  });

  it('enregistre une photo, la sert, la remplace et la retire', async () => {
    const teacher = await signIn('INSTRUCTOR');
    const course = await publishCourse(teacher.agent);
    const saved = await teacher.agent.put('/api/me/avatar').send({ image: PNG }).expect(200);
    const url: string = saved.body.user.avatarUrl;
    expect(url).toMatch(/^\/api\/avatars\/[\w-]{20,}$/);
    const served = await request(app).get(url).expect(200);
    expect(served.headers['content-type']).toBe('image/png');
    expect(served.headers['cache-control']).toMatch(/immutable/);
    expect(served.headers['x-content-type-options']).toBe('nosniff');
    expect(served.body.length).toBeGreaterThan(50);
    // Elle accompagne le nom partout où il est montré.
    const detail = (await request(app).get(`/api/courses/${course.slug}`)).body;
    expect(detail.instructor.avatarUrl).toBe(url);
    expect(detail.instructorAvatarUrl).toBe(url);

    const next = (await teacher.agent.put('/api/me/avatar').send({ image: PNG })).body.user;
    expect(next.avatarUrl).not.toBe(url);
    await request(app).get(url).expect(404);
    const removed = await teacher.agent.delete('/api/me/avatar').expect(200);
    expect(removed.body.user.avatarUrl).toBeNull();
    await request(app).get(next.avatarUrl).expect(404);
    expect(await db.userAvatar.count()).toBe(0);
  });

  it('refuse ce qui n’est pas une petite image', async () => {
    const { agent } = await signIn('STUDENT');
    const send = (image: string) => agent.put('/api/me/avatar').send({ image });
    const text = Buffer.from('<script>alert(1)</script>').toString('base64');
    expect((await send(`data:image/png;base64,${text}`).expect(400)).body.error.code).toBe(
      'invalid_image',
    );
    await send(`data:image/svg+xml;base64,${text}`).expect(400);
    await send('https://exemple.mg/photo.png').expect(400);
    await send(`data:image/jpeg;base64,${'A'.repeat(280_000)}`).expect(400);
    await request(app).put('/api/me/avatar').send({ image: PNG }).expect(401);
  });
});
