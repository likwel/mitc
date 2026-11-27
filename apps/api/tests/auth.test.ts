import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { app, db, resetDatabase, signIn } from './helpers.js';

beforeEach(resetDatabase);
afterAll(() => db.$disconnect());

describe('comptes', () => {
  it('inscrit un apprenant et ouvre une session en cookie HttpOnly', async () => {
    const agent = request.agent(app);
    const response = await agent
      .post('/api/auth/register')
      .send({ name: 'Rija', email: '  Rija@Exemple.MG ', password: 'motdepasse1', role: 'ADMIN' })
      .expect(201);

    // Le rôle demandé par le client est ignoré.
    expect(response.body.user).toMatchObject({ email: 'rija@exemple.mg', role: 'STUDENT' });
    expect(response.body.user).not.toHaveProperty('passwordHash');
    expect(response.headers['set-cookie']?.[0]).toMatch(/HttpOnly.*SameSite=Lax/);
    const me = await agent.get('/api/auth/me').expect(200);
    expect(me.body.user.name).toBe('Rija');
  });

  it('refuse une adresse déjà utilisée et des données invalides', async () => {
    await signIn('STUDENT', 'a@test.local');
    const taken = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Autre', email: 'A@test.local', password: 'motdepasse1' })
      .expect(409);
    expect(taken.body.error.code).toBe('email_taken');

    const invalid = await request(app)
      .post('/api/auth/register')
      .send({ name: 'X', email: 'non', password: 'court' })
      .expect(400);
    expect(Object.keys(invalid.body.error.fields)).toEqual(['name', 'email', 'password']);
  });

  it('donne la même réponse pour un mot de passe faux et un compte inconnu', async () => {
    await signIn('STUDENT', 'a@test.local');
    const attempts = [
      { email: 'a@test.local', password: 'faux-mot-de-passe' },
      { email: 'inconnu@test.local', password: 'motdepasse1' },
    ];
    for (const body of attempts) {
      const response = await request(app).post('/api/auth/login').send(body).expect(401);
      expect(response.body.error.code).toBe('invalid_credentials');
    }
  });

  it('ferme la session à la déconnexion', async () => {
    const { agent } = await signIn();
    await agent.post('/api/auth/logout').expect(204);
    const me = await agent.get('/api/auth/me').expect(200);
    expect(me.body.user).toBeNull();
  });

  it('ignore un jeton falsifié', async () => {
    const response = await request(app)
      .get('/api/me/enrollments')
      .set('Cookie', 'formeo_session=faux.jeton.signature')
      .expect(401);
    expect(response.body.error.code).toBe('unauthorized');
  });

  it('refuse une écriture venue d’une autre origine', async () => {
    const { agent } = await signIn();
    for (const site of ['cross-site', 'same-site']) {
      await agent.post('/api/auth/logout').set('Sec-Fetch-Site', site).expect(403);
    }
    await agent.post('/api/auth/logout').set('Sec-Fetch-Site', 'same-origin').expect(204);
  });
});
