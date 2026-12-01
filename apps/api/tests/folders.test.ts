import request from 'supertest';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { setMailTransport, type Mail } from '../src/lib/mailer.js';
import { app, db, publishCourse, resetDatabase, signIn } from './helpers.js';

const sent: Mail[] = [];
beforeEach(async () => {
  await resetDatabase();
  sent.length = 0;
  setMailTransport(null);
});
afterEach(() => setMailTransport(null));
afterAll(() => db.$disconnect());

/** Un dossier de deux formations (sur trois publiées), appartenant à un apprenant. */
async function scenario() {
  const teacher = await signIn('INSTRUCTOR');
  const courses = [];
  for (const title of ['Dans le dossier', 'Aussi dedans', 'En dehors']) {
    courses.push(await publishCourse(teacher.agent, title));
  }
  const owner = await signIn('STUDENT', 'proprietaire@test.local');
  const folder = (await owner.agent.post('/api/folders').send({ name: 'Équipe' }).expect(201)).body;
  const url = `/api/folders/${folder.id}`;
  for (const course of courses.slice(0, 2)) {
    await owner.agent.put(`${url}/courses/${course.id}`).expect(200);
  }
  const invite = async (email: string) => {
    const response = await owner.agent.post(`${url}/invitations`).send({ email }).expect(201);
    const link: string = response.body.link;
    return { ...response.body, api: `/api${link}` };
  };
  return { teacher, owner, courses, url, folderId: folder.id as number, invite };
}

const titles = (body: { courses: { title: string }[] }) => body.courses.map((c) => c.title);

describe('parcours d’une personne invitée sans compte', () => {
  it('demande de s’inscrire, puis ouvre le dossier et permet de suivre ses formations', async () => {
    const { courses, folderId, invite } = await scenario();
    const created = await invite('nouveau@test.local');
    const visitor = request.agent(app);
    // Sans compte : l'invitation se lit, mais ni le dossier ni les formations ne s'ouvrent.
    const preview = await visitor.get(created.api).expect(200);
    expect(preview.body).toMatchObject({ email: 'nouveau@test.local', status: 'PENDING' });
    await visitor.post(`${created.api}/accept`).expect(401);
    await visitor.get(`/api/folders/${folderId}`).expect(401);

    await visitor
      .post('/api/auth/register')
      .send({ name: 'Nouveau', email: 'nouveau@test.local', password: 'motdepasse1' })
      .expect(201);
    // Inscrit, mais pas encore accepté : le dossier reste fermé.
    await visitor.get(`/api/folders/${folderId}`).expect(404);
    await visitor.post(`${created.api}/accept`).expect(200);
    const folder = (await visitor.get(`/api/folders/${folderId}`).expect(200)).body;
    expect(folder.courses).toHaveLength(2);
    await visitor.post(`/api/courses/${courses[0]!.slug}/enroll`).expect(201);
    await visitor.get(`/api/learn/${courses[0]!.slug}`).expect(200);
  });
});

describe('dossiers de favoris', () => {
  it('range des formations, dans des dossiers privés et sans doublon', async () => {
    const { owner, courses, url } = await scenario();
    await owner.agent.put(`${url}/courses/${courses[0]!.id}`).expect(200);
    const folder = (await owner.agent.get(url).expect(200)).body;
    expect(titles(folder)).toEqual(['Dans le dossier', 'Aussi dedans']);
    await owner.agent.post('/api/folders').send({ name: 'Équipe' }).expect(409);
    await owner.agent.post('/api/folders').send({ name: '  ' }).expect(400);
    await owner.agent.put(`${url}/courses/999999`).expect(404);
    await request(app).get('/api/folders').expect(401);

    const other = await signIn('ADMIN');
    await other.agent.get(url).expect(404);
    await other.agent.delete(url).expect(404);
    expect((await other.agent.get('/api/folders')).body).toEqual({ owned: [], shared: [] });

    await owner.agent.delete(`${url}/courses/${courses[0]!.id}`).expect(200);
    await owner.agent.patch(url).send({ name: 'Nouveau nom' }).expect(200);
    const list = (await owner.agent.get('/api/folders')).body;
    expect(list.owned[0]).toMatchObject({
      name: 'Nouveau nom',
      courseCount: 1,
      courseIds: [courses[1]!.id],
    });
    await owner.agent.delete(url).expect(204);
    expect(await db.course.count()).toBe(3);
  });

  it('ouvre à la personne invitée les seules formations du dossier, en lecture', async () => {
    const { owner, courses, url, folderId, invite } = await scenario();
    const created = await invite('Invitee@Test.local');
    expect(created.emailStatus).toBe('NOT_CONFIGURED');
    expect(created.folder.invitations).toMatchObject([
      { email: 'invitee@test.local', status: 'PENDING' },
    ]);
    // Le jeton n'est pas conservé tel quel.
    const stored = await db.folderInvitation.findFirstOrThrow();
    expect(created.link).not.toContain(stored.tokenHash);

    const preview = await request(app).get(created.api).expect(200);
    expect(preview.body).toMatchObject({
      folderName: 'Équipe',
      email: 'invitee@test.local',
      status: 'PENDING',
      folderId: null,
    });
    await request(app).post(`${created.api}/accept`).expect(401);

    // Le lien ne vaut que pour l'adresse invitée.
    const stranger = await signIn('STUDENT', 'autre@test.local');
    await stranger.agent.post(`${created.api}/accept`).expect(403);
    await stranger.agent.get(url).expect(404);

    const guest = await signIn('INSTRUCTOR', 'invitee@test.local');
    await guest.agent.get(url).expect(404);
    const accepted = await guest.agent.post(`${created.api}/accept`).expect(200);
    expect(accepted.body).toEqual({ folderId });
    await guest.agent.post(`${created.api}/accept`).expect(200);

    const seen = (await guest.agent.get(url).expect(200)).body;
    expect(titles(seen)).toEqual(['Dans le dossier', 'Aussi dedans']);
    expect(seen).toMatchObject({ owned: false, invitations: [] });
    expect((await guest.agent.get('/api/folders')).body.shared).toHaveLength(1);
    // Lecture seule.
    await guest.agent.patch(url).send({ name: 'Pris' }).expect(404);
    await guest.agent.put(`${url}/courses/${courses[2]!.id}`).expect(404);
    await guest.agent.delete(url).expect(404);
    await guest.agent.post(`${url}/invitations`).send({ email: 'x@test.local' }).expect(404);

    const mine = (await owner.agent.get(url)).body;
    expect(mine.invitations[0]).toMatchObject({
      status: 'ACCEPTED',
      memberName: 'Compte INSTRUCTOR',
    });
    await owner.agent.post(`${url}/invitations`).send({ email: 'invitee@test.local' }).expect(409);
  });

  it('retire l’accès : annulation, départ, expiration', async () => {
    const { owner, url, invite } = await scenario();
    const guest = await signIn('STUDENT', 'invitee@test.local');

    const first = await invite('invitee@test.local');
    // Inviter à nouveau remplace le lien.
    const second = await invite('invitee@test.local');
    await guest.agent.post(`${first.api}/accept`).expect(404);

    await db.folderInvitation.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });
    expect((await request(app).get(second.api)).body.status).toBe('EXPIRED');
    await guest.agent.post(`${second.api}/accept`).expect(410);

    const third = await invite('invitee@test.local');
    await guest.agent.post(`${third.api}/accept`).expect(200);
    await guest.agent.post(`${url}/leave`).expect(204);
    await guest.agent.get(url).expect(404);
    await guest.agent.post(`${url}/leave`).expect(404);

    const fourth = await invite('invitee@test.local');
    await guest.agent.post(`${fourth.api}/accept`).expect(200);
    const { invitations } = (await owner.agent.get(url)).body;
    await owner.agent.delete(`${url}/invitations/${invitations[0].id}`).expect(200);
    await guest.agent.get(url).expect(404);
    await request(app).get(fourth.api).expect(404);
  });

  it('ne montre pas une formation retirée du catalogue', async () => {
    const { teacher, owner, courses, url, invite } = await scenario();
    const created = await invite('invitee@test.local');
    const guest = await signIn('STUDENT', 'invitee@test.local');
    await guest.agent.post(`${created.api}/accept`).expect(200);

    await teacher.agent.post(`/api/studio/courses/${courses[0]!.id}/suspend`).expect(200);
    const seen = (await guest.agent.get(url)).body;
    expect(titles(seen)).toEqual(['Aussi dedans']);
    expect(seen).toMatchObject({ unavailableCount: 1, courseIds: [courses[1]!.id] });
    await owner.agent.put(`${url}/courses/${courses[0]!.id}`).expect(404);
  });

  it('envoie l’invitation par e-mail quand un serveur est configuré', async () => {
    const { owner, url, invite } = await scenario();
    await owner.agent.post(`${url}/invitations`).send({ email: 'pas-une-adresse' }).expect(400);
    await owner.agent
      .post(`${url}/invitations`)
      .send({ email: 'proprietaire@test.local' })
      .expect(400);
    await owner.agent.patch(url).send({ name: 'Équipe\nBcc: x@y.z' }).expect(200);

    setMailTransport(async (mail) => void sent.push(mail));
    const created = await invite('invitee@test.local');
    expect(created).toMatchObject({ emailStatus: 'SENT', localLink: true });
    expect(sent[0]!.text).toMatch(/Pas encore inscrit/);
    expect(sent[0]!.html).toContain(`href="http://localhost:5180${created.link}"`);
    expect(sent).toHaveLength(1);
    expect(sent[0]!.to).toBe('invitee@test.local');
    expect(sent[0]!.subject).not.toContain('\n');
    expect(sent[0]!.text).toContain(`http://localhost:5180${created.link}`);

    // Un serveur en panne n'empêche pas de transmettre le lien soi-même.
    setMailTransport(async () => {
      throw new Error('connexion refusée');
    });
    expect((await invite('second@test.local')).emailStatus).toBe('FAILED');
  });
});
