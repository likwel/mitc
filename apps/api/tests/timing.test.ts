import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { db, publishCourse, resetDatabase, signIn } from './helpers.js';

beforeEach(resetDatabase);
afterAll(() => db.$disconnect());

async function scenario() {
  const teacher = await signIn('INSTRUCTOR');
  const student = await signIn('STUDENT');
  const course = await publishCourse(teacher.agent);
  await student.agent.post(`/api/courses/${course.slug}/enroll`).expect(201);
  const base = `/api/learn/${course.slug}`;
  const { enrollmentId } = (await student.agent.get(base).expect(200)).body;
  const ping = (lessonId?: number, resume?: boolean) =>
    student.agent.post(`${base}/session`).send({ lessonId, resume }).expect(200);
  const stop = (paused = false) =>
    student.agent.post(`${base}/session/stop`).send({ paused }).expect(200);
  const timing = async () => (await student.agent.get(`${base}/timing`).expect(200)).body;
  const passQuiz = async () => {
    const questions = await db.question.findMany({
      where: { lessonId: course.quizId },
      include: { choices: true },
    });
    const answers = Object.fromEntries(
      questions.map((q) => [q.id, q.choices.find((c) => c.isCorrect)!.id]),
    );
    return student.agent
      .post(`${base}/lessons/${course.quizId}/quiz`)
      .send({ answers })
      .expect(200);
  };
  return { teacher, student, course, base, enrollmentId, ping, stop, timing, passQuiz };
}

/** Recule les séances et leurs étapes, comme si elles dataient de `seconds`. */
async function age(seconds: number) {
  const back = (date: Date) => new Date(date.getTime() - seconds * 1000);
  for (const s of await db.studySession.findMany()) {
    await db.studySession.update({
      where: { id: s.id },
      data: {
        startedAt: back(s.startedAt),
        lastSeenAt: back(s.lastSeenAt),
        endedAt: s.endedAt ? back(s.endedAt) : null,
      },
    });
  }
  for (const s of await db.studyStep.findMany()) {
    await db.studyStep.update({
      where: { id: s.id },
      data: { startedAt: back(s.startedAt), endedAt: back(s.endedAt) },
    });
  }
}

/** Un nombre de secondes, à l'arrondi et à la durée du test près. */
const about = (value: number, expected: number) => {
  expect(value).toBeGreaterThanOrEqual(expected - 1);
  expect(value).toBeLessThanOrEqual(expected + 2);
};

describe('temps par étape', () => {
  it('enregistre chaque étape et chaque sortie, et cumule le total', async () => {
    const { course, ping, stop, timing } = await scenario();
    await ping(course.readingId);
    await age(60);
    await ping(course.readingId); // simple signal : la même étape continue
    await age(30);
    await ping(course.quizId); // changement de leçon
    await age(20);
    await stop(true); // pause
    await age(600); // le temps d'arrêt ne compte pas
    await ping(course.readingId, true); // reprise voulue
    await age(10);
    await stop(); // sortie de la formation

    const result = await timing();
    expect(result.stepCount).toBe(3);
    expect(result.steps.map((s: { exit: string }) => s.exit)).toEqual(['LEAVE', 'PAUSE', 'LESSON']);
    const [leave, pause, change] = result.steps;
    expect(change.lessonTitle).toBe('Lecture');
    about(change.seconds, 90);
    expect(pause.lessonTitle).toBe('Quiz');
    about(pause.seconds, 20);
    about(leave.seconds, 10);
    expect(
      result.lessons.map((l: { title: string; moduleTitle: string }) => [l.title, l.moduleTitle]),
    ).toEqual([
      ['Lecture', 'Module 1'],
      ['Quiz', 'Module 1'],
    ]);
    about(result.lessons[0].seconds, 100);
    about(result.lessons[1].seconds, 20);
    about(result.totalSeconds, 120);
    expect(result).toMatchObject({ otherSeconds: 0, finalSeconds: null, completedAt: null });
  });

  it('clôt au dernier signal une étape abandonnée sans sortie', async () => {
    const { course, base, student, ping, timing } = await scenario();
    await ping(course.readingId);
    await age(40);
    await ping(course.readingId);
    await age(3600); // navigateur fermé brutalement : plus aucun signal

    let result = await timing();
    expect(result.steps[0]).toMatchObject({ exit: 'TIMEOUT' });
    about(result.steps[0].seconds, 40);
    about(result.totalSeconds, 40);

    // La séance suivante enregistre cette interruption, qu'elle vienne d'un signal…
    await ping(course.quizId);
    expect((await db.studyStep.findMany({ orderBy: { id: 'asc' } }))[0]!.exit).toBe('TIMEOUT');
    // … ou d'une sortie tardive.
    await age(3600);
    await student.agent.post(`${base}/session/stop`).expect(200);
    expect((await db.studyStep.findMany()).map((s) => s.exit)).toEqual(['TIMEOUT', 'TIMEOUT']);
    result = await timing();
    about(result.totalSeconds, 40);
  });

  it('ne perd rien quand la leçon arrive après le début, ou n’est pas du cours', async () => {
    const { teacher, course, ping, stop, timing } = await scenario();
    await ping();
    await age(15);
    await ping(course.readingId);
    const other = await publishCourse(teacher.agent, 'Autre formation');
    await age(15);
    await ping(other.readingId);
    await stop();

    const result = await timing();
    expect(result.stepCount).toBe(1);
    about(result.lessons[0].seconds, 30);
    expect(result.otherSeconds).toBe(0);
  });

  it('garde le temps d’une leçon supprimée et signale le temps sans détail', async () => {
    const { course, ping, stop, timing } = await scenario();
    await ping(course.readingId);
    await age(25);
    await stop();
    await db.lesson.delete({ where: { id: course.readingId } });
    let result = await timing();
    expect(result.lessons).toMatchObject([{ lessonId: null, title: 'Lecture' }]);

    // Une séance enregistrée avant le suivi par étape.
    await db.studyStep.deleteMany();
    result = await timing();
    expect(result.lessons).toEqual([]);
    about(result.otherSeconds, 25);
  });

  it('fige le temps total final à la fin, séance en cours comprise', async () => {
    const t = await scenario();
    await t.ping(t.course.readingId);
    await t.stop();
    await age(100);
    await t.ping(t.course.readingId);
    await age(50);
    await t.student.agent.post(`${t.base}/lessons/${t.course.readingId}/complete`).expect(200);
    expect((await t.timing()).finalSeconds).toBeNull();
    await t.ping(t.course.quizId);
    await age(30);
    const done = await t.passQuiz();
    const final: number = done.body.state.finalSeconds;
    about(final, 80);

    // Les révisions s'ajoutent au cumul, pas au temps final.
    await age(70);
    await t.stop();
    const result = await t.timing();
    expect(result.finalSeconds).toBe(final);
    expect(result.completedAt).not.toBeNull();
    about(result.totalSeconds, 150);
    const mine = (await t.student.agent.get('/api/me/enrollments')).body.items[0];
    expect(mine.totalSeconds).toBe(result.totalSeconds);
    expect(mine.state.finalSeconds).toBe(final);
    const followed = (await t.teacher.agent.get('/api/learners')).body.items[0];
    expect(followed).toMatchObject({ totalSeconds: result.totalSeconds, finalSeconds: final });
  });

  it('montre le détail à l’apprenant, à son formateur et à l’administrateur seulement', async () => {
    const { teacher, course, base, enrollmentId, ping, timing } = await scenario();
    await ping(course.readingId);
    const url = `/api/learners/${enrollmentId}/timing`;
    const own = await timing();
    const seen = (await teacher.agent.get(url).expect(200)).body;
    expect(seen.steps).toMatchObject([{ lessonTitle: 'Lecture', exit: null }]);
    expect(seen.steps[0].startedAt).toBe(own.steps[0].startedAt);

    const admin = await signIn('ADMIN');
    await admin.agent.get(url).expect(200);
    const other = await signIn('INSTRUCTOR', 'autre@test.local');
    await other.agent.get(url).expect(404);
    const stranger = await signIn('STUDENT', 'inconnu@test.local');
    await stranger.agent.get(url).expect(403);
    await stranger.agent.get(`${base}/timing`).expect(403);
  });
});
