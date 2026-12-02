import {
  QUIZ_PASS_SCORE,
  type Certificate,
  type EnrollmentQuery,
  type EnrollmentStatus,
  type LearnOutline,
  type LessonContent,
  type MyEnrollment,
  type MyEnrollmentPage,
  type QuizResult,
} from '@formeo/shared';
import { db, type Tx } from '../../db.js';
import { conflict, forbidden, HttpError, notFound } from '../../lib/errors.js';
import {
  courseCardInclude,
  courseBilling,
  publicModules,
  toCourseCard,
} from '../catalog/course-card.js';
import { assertOpen } from '../catalog/visibility.js';
import { normalize } from '../../lib/text.js';
import { billingInclude } from '../payments/followed.js';
import { courseFiles } from '../resources/resources.js';
import { totalSeconds } from '../study/session.js';
import { enrollmentState, lockEnrollment, stateFrom, syncCompletion } from './progress.js';

/** Tout ce que la personne suit, avec son avancement, du plus récent au plus ancien. */
async function allEnrollments(userId: number): Promise<MyEnrollment[]> {
  const enrollments = await db.enrollment.findMany({
    where: { userId, course: { deletedAt: null } },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    include: {
      course: { include: courseCardInclude },
      ...billingInclude,
      // Toutes les séances : le temps écoulé les additionne.
      studySessions: true,
    },
  });
  const now = new Date();
  return enrollments.map((enrollment) => {
    const lessons = enrollment.course.modules.flatMap((module) => module.lessons);
    const state = stateFrom(
      enrollment,
      lessons.map((lesson) => lesson.id),
      enrollment.course.certificateEnabled,
    );
    return {
      course: toCourseCard(enrollment.course),
      state,
      enrolledAt: enrollment.createdAt.toISOString(),
      suspended: !!enrollment.course.suspendedAt && enrollment.course.instructorId !== userId,
      nextLessonTitle: lessons.find((l) => l.id === state.nextLessonId)?.title ?? null,
      totalSeconds: totalSeconds(enrollment.studySessions, now),
      billing: courseBilling(enrollment.course, enrollment),
    };
  });
}

const statusOf = ({ state }: MyEnrollment): Exclude<EnrollmentStatus, 'all'> =>
  state.completedAt ? 'done' : state.completedLessons ? 'active' : 'todo';

export async function myEnrollments(
  userId: number,
  query: EnrollmentQuery,
): Promise<MyEnrollmentPage> {
  const all = await allEnrollments(userId);
  const words = normalize(query.q ?? '')
    .split(' ')
    .filter(Boolean);
  const found = all.filter((item) => {
    const { course } = item;
    const text = normalize(`${course.title} ${course.category.name} ${course.instructorName}`);
    return (
      (query.status === 'all' || statusOf(item) === query.status) &&
      (!query.level || course.level === query.level) &&
      (!query.category || course.category.slug === query.category) &&
      words.every((word) => text.includes(word))
    );
  });
  if (query.sort === 'progress') found.sort((a, b) => b.state.percent - a.state.percent);
  if (query.sort === 'title') {
    found.sort((a, b) => a.course.title.localeCompare(b.course.title, 'fr'));
  }
  const open = all.filter((item) => !item.suspended && !item.state.completedAt);
  const count = (status: EnrollmentStatus) =>
    all.filter((item) => statusOf(item) === status).length;
  const categories = new Map(all.map(({ course }) => [course.category.slug, course.category]));
  const start = (query.page - 1) * query.pageSize;
  return {
    items: found.slice(start, start + query.pageSize),
    total: found.length,
    page: query.page,
    pageSize: query.pageSize,
    counts: {
      all: all.length,
      active: count('active'),
      todo: count('todo'),
      done: count('done'),
      certificates: all.filter((item) => item.state.certificateCode).length,
    },
    categories: [...categories.values()].sort((a, b) => a.name.localeCompare(b.name, 'fr')),
    resume: open.find((item) => item.state.completedLessons > 0) ?? open[0] ?? null,
  };
}

async function requireEnrollment(tx: Tx, userId: number, courseId: number) {
  const enrollment = await enrollmentState(tx, userId, courseId);
  if (!enrollment) throw forbidden('Inscrivez-vous à la formation pour accéder aux leçons.');
  return enrollment;
}

export async function learnOutline(slug: string, userId: number): Promise<LearnOutline> {
  const course = await db.course.findUnique({ where: { slug }, include: courseCardInclude });
  if (!course) throw notFound('Formation introuvable.');
  await assertOpen(db, course.id, userId);
  const enrollment = await requireEnrollment(db, userId, course.id);
  const done = new Set(
    (
      await db.lessonProgress.findMany({
        where: { enrollmentId: enrollment.id },
        select: { lessonId: true },
      })
    ).map((p) => p.lessonId),
  );
  return {
    course: {
      id: course.id,
      slug: course.slug,
      title: course.title,
      certificateEnabled: course.certificateEnabled,
    },
    files: courseFiles(course.slug),
    enrollmentId: enrollment.id,
    modules: publicModules(course).map((module) => ({
      ...module,
      lessons: module.lessons.map((lesson) => ({ ...lesson, completed: done.has(lesson.id) })),
    })),
    state: enrollment.state,
    billing: courseBilling(
      course,
      await db.enrollment.findUniqueOrThrow({
        where: { id: enrollment.id },
        include: billingInclude,
      }),
    ),
  };
}

/** La leçon, si elle appartient bien à ce cours et que l'utilisateur y est inscrit. */
async function findLesson(tx: Tx, slug: string, lessonId: number, userId: number) {
  const course = await tx.course.findUnique({ where: { slug }, select: { id: true } });
  if (!course) throw notFound('Formation introuvable.');
  await assertOpen(tx, course.id, userId);
  const enrollment = await requireEnrollment(tx, userId, course.id);
  const lesson = await tx.lesson.findFirst({
    where: { id: lessonId, module: { courseId: course.id } },
    include: {
      questions: {
        orderBy: [{ position: 'asc' }, { id: 'asc' }],
        include: { choices: { orderBy: [{ position: 'asc' }, { id: 'asc' }] } },
      },
    },
  });
  if (!lesson) throw notFound('Leçon introuvable.');
  return { courseId: course.id, enrollment, lesson };
}

export async function lessonContent(
  slug: string,
  lessonId: number,
  userId: number,
): Promise<LessonContent> {
  const { enrollment, lesson } = await findLesson(db, slug, lessonId, userId);
  const [progress, best] = await Promise.all([
    db.lessonProgress.findUnique({
      where: { enrollmentId_lessonId: { enrollmentId: enrollment.id, lessonId } },
    }),
    db.quizAttempt.aggregate({
      where: { enrollmentId: enrollment.id, lessonId },
      _max: { score: true },
    }),
  ]);
  return {
    id: lesson.id,
    title: lesson.title,
    type: lesson.type,
    durationMinutes: lesson.durationMinutes,
    content: lesson.content,
    videoUrl: lesson.videoUrl,
    completed: !!progress,
    // Les bonnes réponses ne quittent jamais le serveur à cette étape.
    questions: lesson.questions.map((question) => ({
      id: question.id,
      prompt: question.prompt,
      choices: question.choices.map(({ id, label }) => ({ id, label })),
    })),
    bestScore: best._max.score,
  };
}

async function markDone(tx: Tx, enrollmentId: number, lessonId: number) {
  await tx.lessonProgress.upsert({
    where: { enrollmentId_lessonId: { enrollmentId, lessonId } },
    create: { enrollmentId, lessonId },
    update: {},
  });
  await syncCompletion(tx, enrollmentId);
}

export async function completeLesson(slug: string, lessonId: number, userId: number) {
  return db.$transaction(async (tx) => {
    const { courseId, enrollment, lesson } = await findLesson(tx, slug, lessonId, userId);
    if (lesson.type === 'QUIZ') {
      throw conflict('Réussissez le quiz pour valider cette leçon.', 'quiz_required');
    }
    await lockEnrollment(tx, enrollment.id);
    await markDone(tx, enrollment.id, lessonId);
    return (await requireEnrollment(tx, userId, courseId)).state;
  });
}

export async function submitQuiz(
  slug: string,
  lessonId: number,
  userId: number,
  answers: Record<string, number>,
): Promise<QuizResult> {
  return db.$transaction(async (tx) => {
    const { courseId, enrollment, lesson } = await findLesson(tx, slug, lessonId, userId);
    if (lesson.type !== 'QUIZ' || lesson.questions.length === 0) {
      throw conflict('Cette leçon n’est pas un quiz.', 'not_a_quiz');
    }

    const graded = lesson.questions.map((question) => {
      const chosen = question.choices.find((c) => c.id === answers[String(question.id)]);
      if (!chosen) {
        throw new HttpError(
          400,
          'incomplete_quiz',
          'Répondez à toutes les questions (rechargez la page si le quiz a changé).',
        );
      }
      return { question, correct: chosen.isCorrect };
    });

    const good = graded.filter((g) => g.correct).length;
    const score = Math.round((good / graded.length) * 100);
    const passed = score >= QUIZ_PASS_SCORE;

    await lockEnrollment(tx, enrollment.id);
    await tx.quizAttempt.create({
      data: { enrollmentId: enrollment.id, lessonId, score, passed },
    });
    if (passed) await markDone(tx, enrollment.id, lessonId);

    return {
      score,
      passed,
      corrections: graded.map(({ question, correct }) => ({
        questionId: question.id,
        correct,
        correctChoiceId: passed ? (question.choices.find((c) => c.isCorrect)?.id ?? null) : null,
        explanation: passed ? question.explanation || null : null,
      })),
      state: (await requireEnrollment(tx, userId, courseId)).state,
    };
  });
}

/** Vérification publique d'un certificat : aucune donnée de contact n'est exposée. */
export async function certificate(code: string): Promise<Certificate> {
  const enrollment = await db.enrollment.findUnique({
    where: { certificateCode: code.toUpperCase() },
    include: { user: { select: { name: true } }, course: { include: courseCardInclude } },
  });
  if (!enrollment?.completedAt || !enrollment.certificateCode) {
    throw notFound('Aucun certificat ne correspond à ce code.');
  }
  const card = toCourseCard(enrollment.course);
  return {
    code: enrollment.certificateCode,
    learnerName: enrollment.user.name,
    courseTitle: card.title,
    courseSlug: card.slug,
    instructorName: card.instructorName,
    durationMinutes: card.durationMinutes,
    completedAt: enrollment.completedAt.toISOString(),
  };
}
