import type {
  CourseCreateInput,
  CourseUpdateInput,
  LessonData,
  ModuleInput,
  StudioCourse,
  StudioCourseSummary,
  StudioLesson,
  User,
} from '@formeo/shared';
import { db, type Tx } from '../../db.js';
import { conflict, forbidden, HttpError, notFound } from '../../lib/errors.js';
import { isUniqueViolation } from '../../lib/prisma-errors.js';
import { normalize, slugify } from '../../lib/text.js';
import {
  courseCardInclude,
  coursePrice,
  toCourseCard,
  toModuleOutlines,
  type CourseWithOutline,
} from '../catalog/course-card.js';
import { issueMissingCertificates, lockEnrollment, syncCompletion } from '../learning/progress.js';

/** Un formateur ne voit que ses cours ; un administrateur les voit tous. */
const anyOwned = (user: User) => (user.role === 'ADMIN' ? {} : { instructorId: user.id });
/** Les mêmes, hors corbeille. */
const ownedBy = (user: User) => ({ ...anyOwned(user), deletedAt: null });

/** Une mesure prise par un administrateur ne peut être levée que par un administrateur. */
const canUndo = (user: User, authorId: number | null) =>
  user.role === 'ADMIN' || authorId === user.id;

const toSummary = (user: User, course: CourseWithOutline): StudioCourseSummary => ({
  ...toCourseCard(course),
  price: coursePrice(course),
  showPriceInLists: course.showPriceInLists,
  published: course.published,
  updatedAt: course.updatedAt.toISOString(),
  suspended: !!course.suspendedAt,
  canReactivate: !!course.suspendedAt && canUndo(user, course.suspendedById),
  deletedAt: course.deletedAt?.toISOString() ?? null,
  canRestore: !!course.deletedAt && canUndo(user, course.deletedById),
});

export async function listOwnCourses(user: User, trash = false): Promise<StudioCourseSummary[]> {
  const courses = await db.course.findMany({
    where: { ...anyOwned(user), deletedAt: trash ? { not: null } : null },
    include: courseCardInclude,
    orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
  });
  return courses.map((course) => toSummary(user, course));
}

export async function getOwnCourse(user: User, id: number): Promise<StudioCourse> {
  const course = await db.course.findFirst({
    where: { id, ...ownedBy(user) },
    include: courseCardInclude,
  });
  // 404 et non 403 : l'existence du cours d'un autre formateur n'est pas révélée.
  if (!course) throw notFound('Formation introuvable.');
  return {
    ...toSummary(user, course),
    categoryId: course.categoryId,
    description: course.description,
    language: course.language,
    outcomes: course.outcomes,
    skills: course.skills,
    prerequisites: course.prerequisites,
    deliverable: course.deliverable,
    certificateEnabled: course.certificateEnabled,
    defaultRateAr: course.instructor.hourlyRateAr,
    modules: toModuleOutlines(course),
  };
}

async function categoryName(categoryId: number): Promise<string> {
  const category = await db.category.findUnique({ where: { id: categoryId } });
  if (!category) {
    throw new HttpError(400, 'validation_error', 'Catégorie inconnue.', {
      categoryId: 'Catégorie inconnue.',
    });
  }
  return category.name;
}

export const searchText = (parts: string[]) => normalize(parts.join(' '));

export async function createCourse(user: User, input: CourseCreateInput): Promise<StudioCourse> {
  const category = await categoryName(input.categoryId);
  const base = slugify(input.title);
  for (let attempt = 1; attempt <= 50; attempt++) {
    try {
      const course = await db.course.create({
        data: {
          ...input,
          slug: attempt === 1 ? base : `${base}-${attempt}`,
          description: '',
          searchText: searchText([input.title, input.subtitle, category]),
          instructorId: user.id,
        },
      });
      return getOwnCourse(user, course.id);
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
    }
  }
  throw conflict('Choisissez un titre différent.', 'slug_taken');
}

export async function updateCourse(
  user: User,
  id: number,
  input: CourseUpdateInput,
): Promise<StudioCourse> {
  const current = await getOwnCourse(user, id);
  const next = { ...current, ...input };

  if (input.published && !current.published) {
    if (current.lessonCount === 0) {
      throw conflict('Ajoutez au moins une leçon avant de publier.', 'empty_course');
    }
    if (!next.description?.trim()) {
      throw conflict('Ajoutez une description avant de publier.', 'missing_description');
    }
  }

  const category = await categoryName(next.categoryId!);
  await db.$transaction(async (tx) => {
    await tx.course.update({
      where: { id },
      data: {
        ...input,
        searchText: searchText([next.title!, next.subtitle!, category, ...(next.skills ?? [])]),
      },
    });
    if (input.certificateEnabled && !current.certificateEnabled) {
      await issueMissingCertificates(tx, id);
    }
  });
  return getOwnCourse(user, id);
}

/** Affiche ou masque le prix dans les listes pour toutes les formations du studio. */
export async function setPriceDisplay(user: User, show: boolean): Promise<void> {
  // En SQL : la date de modification, qui ordonne la liste, reste inchangée.
  await db.$executeRaw`
    UPDATE courses SET show_price_in_lists = ${show}
    WHERE deleted_at IS NULL AND (${user.role === 'ADMIN'} OR instructor_id = ${user.id})`;
}

export async function suspendCourse(user: User, id: number): Promise<StudioCourse> {
  const course = await getOwnCourse(user, id);
  // Un administrateur reprend à son compte une suspension du créateur.
  if (!course.suspended || user.role === 'ADMIN') {
    await db.course.update({
      where: { id },
      data: { suspendedAt: new Date(), suspendedById: user.id },
    });
  }
  return getOwnCourse(user, id);
}

export async function reactivateCourse(user: User, id: number): Promise<StudioCourse> {
  const course = await getOwnCourse(user, id);
  if (course.suspended) {
    if (!course.canReactivate) {
      throw forbidden('Seul un administrateur peut lever cette suspension.');
    }
    await db.course.update({ where: { id }, data: { suspendedAt: null, suspendedById: null } });
  }
  return getOwnCourse(user, id);
}

/** Met à la corbeille : rien n'est effacé, la formation disparaît pour tout le monde. */
export async function deleteCourse(user: User, id: number): Promise<void> {
  await getOwnCourse(user, id);
  await db.course.update({ where: { id }, data: { deletedAt: new Date(), deletedById: user.id } });
}

async function findTrashed(user: User, id: number) {
  const course = await db.course.findFirst({
    where: { id, ...anyOwned(user), deletedAt: { not: null } },
    select: { deletedById: true },
  });
  if (!course) throw notFound('Formation introuvable.');
  if (!canUndo(user, course.deletedById)) {
    throw forbidden('Cette formation a été supprimée par un administrateur.');
  }
}

export async function restoreCourse(user: User, id: number): Promise<void> {
  await findTrashed(user, id);
  await db.course.update({ where: { id }, data: { deletedAt: null, deletedById: null } });
}

export async function destroyCourse(user: User, id: number): Promise<void> {
  await findTrashed(user, id);
  // Effacer définitivement supprimerait la progression et les certificats des inscrits.
  const { count } = await db.course.deleteMany({ where: { id, enrollments: { none: {} } } });
  if (count === 0) {
    throw conflict(
      'Cette formation a des inscrits : elle reste dans la corbeille pour préserver leurs certificats.',
      'has_enrollments',
    );
  }
}

const touch = (tx: Tx, courseId: number) =>
  tx.course.update({ where: { id: courseId }, data: { updatedAt: new Date() } });

async function findModule(user: User, id: number) {
  const module = await db.module.findFirst({ where: { id, course: ownedBy(user) } });
  if (!module) throw notFound('Module introuvable.');
  return module;
}

async function findLesson(user: User, id: number) {
  const lesson = await db.lesson.findFirst({
    where: { id, module: { course: ownedBy(user) } },
    include: {
      module: { select: { courseId: true } },
      questions: {
        orderBy: [{ position: 'asc' }, { id: 'asc' }],
        include: { choices: { orderBy: [{ position: 'asc' }, { id: 'asc' }] } },
      },
    },
  });
  if (!lesson) throw notFound('Leçon introuvable.');
  return lesson;
}

export async function createModule(
  user: User,
  courseId: number,
  input: ModuleInput,
): Promise<StudioCourse> {
  await getOwnCourse(user, courseId);
  await db.$transaction(async (tx) => {
    const last = await tx.module.aggregate({ where: { courseId }, _max: { position: true } });
    await tx.module.create({
      data: { ...input, courseId, position: (last._max.position ?? 0) + 1 },
    });
    await touch(tx, courseId);
  });
  return getOwnCourse(user, courseId);
}

export async function updateModule(user: User, id: number, input: ModuleInput) {
  const module = await findModule(user, id);
  await db.$transaction(async (tx) => {
    await tx.module.update({ where: { id }, data: input });
    await touch(tx, module.courseId);
  });
  return getOwnCourse(user, module.courseId);
}

/**
 * Après un retrait de leçons, une formation publiée ne doit pas rester vide, et les
 * inscrits qui ont désormais tout terminé reçoivent leur certificat.
 */
async function afterLessonsRemoved(tx: Tx, courseId: number) {
  const remaining = await tx.lesson.count({ where: { module: { courseId } } });
  const course = await tx.course.findUniqueOrThrow({ where: { id: courseId } });
  if (remaining === 0 && course.published) {
    throw conflict(
      'Une formation publiée doit garder au moins une leçon : retirez-la d’abord du catalogue.',
      'empty_course',
    );
  }
  await touch(tx, courseId);
  const pending = await tx.enrollment.findMany({
    where: { courseId, completedAt: null },
    select: { id: true },
    orderBy: { id: 'asc' },
  });
  for (const { id } of pending) {
    await lockEnrollment(tx, id);
    await syncCompletion(tx, id);
  }
}

export async function deleteModule(user: User, id: number) {
  const module = await findModule(user, id);
  await db.$transaction(async (tx) => {
    await tx.module.delete({ where: { id } });
    await afterLessonsRemoved(tx, module.courseId);
  });
  return getOwnCourse(user, module.courseId);
}

/** Échange un élément avec son voisin puis renumérote la liste. */
function reorder(ids: number[], id: number, direction: 'up' | 'down'): number[] {
  const from = ids.indexOf(id);
  const to = from + (direction === 'up' ? -1 : 1);
  if (from < 0 || to < 0 || to >= ids.length) return ids;
  const copy = [...ids];
  [copy[from], copy[to]] = [copy[to]!, copy[from]!];
  return copy;
}

const ordered = {
  orderBy: [{ position: 'asc' as const }, { id: 'asc' as const }],
  select: { id: true },
};

export async function moveModule(user: User, id: number, direction: 'up' | 'down') {
  const { courseId } = await findModule(user, id);
  await db.$transaction(async (tx) => {
    const siblings = await tx.module.findMany({ where: { courseId }, ...ordered });
    const ids = reorder(
      siblings.map((s) => s.id),
      id,
      direction,
    );
    for (const [index, moduleId] of ids.entries()) {
      await tx.module.update({ where: { id: moduleId }, data: { position: index + 1 } });
    }
    await touch(tx, courseId);
  });
  return getOwnCourse(user, courseId);
}

export async function moveLesson(user: User, id: number, direction: 'up' | 'down') {
  const lesson = await findLesson(user, id);
  await db.$transaction(async (tx) => {
    const siblings = await tx.lesson.findMany({
      where: { moduleId: lesson.moduleId },
      ...ordered,
    });
    const ids = reorder(
      siblings.map((s) => s.id),
      id,
      direction,
    );
    for (const [index, lessonId] of ids.entries()) {
      await tx.lesson.update({ where: { id: lessonId }, data: { position: index + 1 } });
    }
    await touch(tx, lesson.module.courseId);
  });
  return getOwnCourse(user, lesson.module.courseId);
}

export async function getLesson(user: User, id: number): Promise<StudioLesson> {
  const lesson = await findLesson(user, id);
  return {
    id: lesson.id,
    moduleId: lesson.moduleId,
    courseId: lesson.module.courseId,
    title: lesson.title,
    type: lesson.type,
    durationMinutes: lesson.durationMinutes,
    content: lesson.content,
    videoUrl: lesson.videoUrl,
    questions: lesson.questions.map((question) => ({
      prompt: question.prompt,
      explanation: question.explanation,
      choices: question.choices.map(({ label, isCorrect }) => ({ label, isCorrect })),
    })),
  };
}

/** Champs d'une leçon, en écartant ce qui ne correspond pas à son type. */
const lessonFields = ({ questions: _, videoUrl, ...input }: LessonData) => ({
  ...input,
  videoUrl: input.type === 'VIDEO' ? videoUrl || null : null,
});

async function writeQuestions(tx: Tx, lessonId: number, input: LessonData) {
  if (input.type !== 'QUIZ') return;
  for (const [index, { choices, ...question }] of input.questions.entries()) {
    await tx.question.create({
      data: {
        ...question,
        lessonId,
        position: index + 1,
        choices: { create: choices.map((choice, i) => ({ ...choice, position: i + 1 })) },
      },
    });
  }
}

export async function createLesson(
  user: User,
  moduleId: number,
  input: LessonData,
): Promise<StudioLesson> {
  const module = await findModule(user, moduleId);
  const id = await db.$transaction(async (tx) => {
    const last = await tx.lesson.aggregate({ where: { moduleId }, _max: { position: true } });
    const lesson = await tx.lesson.create({
      data: { ...lessonFields(input), moduleId, position: (last._max.position ?? 0) + 1 },
    });
    await writeQuestions(tx, lesson.id, input);
    await touch(tx, module.courseId);
    return lesson.id;
  });
  return getLesson(user, id);
}

export async function updateLesson(user: User, id: number, input: LessonData) {
  const lesson = await findLesson(user, id);
  await db.$transaction(async (tx) => {
    await tx.lesson.update({ where: { id }, data: lessonFields(input) });
    await tx.question.deleteMany({ where: { lessonId: id } });
    await writeQuestions(tx, id, input);
    await touch(tx, lesson.module.courseId);
  });
  return getLesson(user, id);
}

export async function deleteLesson(user: User, id: number) {
  const lesson = await findLesson(user, id);
  await db.$transaction(async (tx) => {
    await tx.lesson.delete({ where: { id } });
    await afterLessonsRemoved(tx, lesson.module.courseId);
  });
  return getOwnCourse(user, lesson.module.courseId);
}
