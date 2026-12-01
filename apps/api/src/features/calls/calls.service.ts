import type { CallInfo, ClassroomLesson, ClassroomOutline, User } from '@formeo/shared';
import { config } from '../../config.js';
import { db } from '../../db.js';
import { learnersOnly, notFound } from '../../lib/errors.js';
import { courseCardInclude, courseBilling, publicModules } from '../catalog/course-card.js';
import { assertOpen } from '../catalog/visibility.js';
import { notify } from '../notifications/notifications.service.js';
import { billingInclude } from '../payments/followed.js';

/** Une nouvelle sonnerie n'est envoyée qu'après ce délai. */
const RING_AGAIN_MS = 2 * 60_000;

/** Un appel ne réunit que l'apprenant d'une inscription et le formateur du cours. */
export async function findCall(user: User, enrollmentId: number) {
  const enrollment = await db.enrollment.findUnique({
    where: { id: enrollmentId },
    include: {
      user: { select: { id: true, name: true, role: true } },
      course: {
        select: { title: true, slug: true, instructor: { select: { id: true, name: true } } },
      },
    },
  });
  const learner = enrollment?.user;
  const instructor = enrollment?.course.instructor;
  const isLearner = learner?.id === user.id;
  // 404 pour tout autre compte, et quand les deux rôles sont la même personne.
  if (!learner || !instructor || learner.id === instructor.id) throw notFound('Appel introuvable.');
  if (!isLearner && instructor.id !== user.id) throw notFound('Appel introuvable.');
  // Seul un compte apprenant suit une formation : une ancienne inscription ne suffit pas.
  if (learner.role !== 'STUDENT') {
    throw isLearner ? learnersOnly() : notFound('Appel introuvable.');
  }

  await assertOpen(db, enrollment.courseId, user.id);
  const peer = isLearner ? instructor : learner;
  const info: CallInfo = {
    enrollmentId,
    courseId: enrollment.courseId,
    courseTitle: enrollment.course.title,
    courseSlug: enrollment.course.slug,
    peerId: peer.id,
    peerName: peer.name,
    role: isLearner ? 'LEARNER' : 'INSTRUCTOR',
    iceServers: config.iceServers,
  };
  return {
    info,
    peerId: peer.id,
    learnerId: learner.id,
    instructorId: instructor.id,
    courseId: enrollment.courseId,
  };
}

/** Programme de la formation et avancement de l'apprenant, pour les deux participants. */
export async function classroomOutline(
  courseId: number,
  enrollmentId: number,
  role: CallInfo['role'],
): Promise<ClassroomOutline> {
  const [course, enrollment] = await Promise.all([
    db.course.findUniqueOrThrow({ where: { id: courseId }, include: courseCardInclude }),
    db.enrollment.findUniqueOrThrow({
      where: { id: enrollmentId },
      include: billingInclude,
    }),
  ]);
  const done = new Set(enrollment.progress.map((progress) => progress.lessonId));
  return {
    modules: publicModules(course).map((module) => ({
      ...module,
      lessons: module.lessons.map((lesson) => ({ ...lesson, completed: done.has(lesson.id) })),
    })),
    completedAt: enrollment.completedAt?.toISOString() ?? null,
    certificateCode:
      role === 'LEARNER' && course.certificateEnabled ? enrollment.certificateCode : null,
    billing: courseBilling(course, enrollment),
  };
}

/** Titre d'une leçon de la formation ; refuse toute autre leçon. */
export async function classroomLessonTitle(courseId: number, lessonId: number): Promise<string> {
  const lesson = await db.lesson.findFirst({
    where: { id: lessonId, module: { courseId } },
    select: { title: true },
  });
  if (!lesson) throw notFound('Leçon introuvable.');
  return lesson.title;
}

/** La leçon telle que les deux la lisent : les bonnes réponses restent sur le serveur. */
export async function classroomLesson(
  courseId: number,
  lessonId: number,
): Promise<ClassroomLesson> {
  const lesson = await db.lesson.findFirst({
    where: { id: lessonId, module: { courseId } },
    include: {
      questions: {
        orderBy: [{ position: 'asc' }, { id: 'asc' }],
        include: { choices: { orderBy: [{ position: 'asc' }, { id: 'asc' }] } },
      },
    },
  });
  if (!lesson) throw notFound('Leçon introuvable.');
  const { id, title, type, durationMinutes, content, videoUrl } = lesson;
  return {
    id,
    title,
    type,
    durationMinutes,
    content,
    videoUrl,
    questions: lesson.questions.map((question) => ({
      id: question.id,
      prompt: question.prompt,
      choices: question.choices.map((choice) => ({ id: choice.id, label: choice.label })),
    })),
  };
}

/** Prévient l'autre participant que quelqu'un l'attend. */
export async function ring(userId: number, peerId: number, enrollmentId: number) {
  const recent = await db.notification.findFirst({
    where: {
      userId: peerId,
      enrollmentId,
      type: 'CALL_WAITING',
      createdAt: { gt: new Date(Date.now() - RING_AGAIN_MS) },
    },
  });
  if (!recent) {
    await notify(db, { userId: peerId, actorId: userId, enrollmentId, type: 'CALL_WAITING' });
  }
}
