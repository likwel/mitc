import type {
  Category,
  CourseDetail,
  CourseList,
  CourseQuery,
  Review,
  ReviewInput,
  User,
} from '@formeo/shared';
import { db, type Tx } from '../../db.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { forbidden, notFound } from '../../lib/errors.js';
import { avatarUrl } from '../../lib/avatar.js';
import { normalize } from '../../lib/text.js';
import { enrollmentState } from '../learning/progress.js';
import { billingInclude } from '../payments/followed.js';
import { totalSeconds } from '../study/session.js';
import {
  courseCardInclude,
  courseBilling,
  publicModules,
  publicPrice,
  toCourseCard,
} from './course-card.js';
import { estimatedHourly, hourlyAverage } from './pricing.js';
import { assertOpen, listed } from './visibility.js';

export async function listCategories(): Promise<Category[]> {
  const categories = await db.category.findMany({
    orderBy: { name: 'asc' },
    include: { _count: { select: { courses: { where: listed } } } },
  });
  return categories.map(({ id, slug, name, _count }) => ({
    id,
    slug,
    name,
    courseCount: _count.courses,
  }));
}

/** Tris sur des valeurs calculées à partir des leçons. */
type ComputedSort = 'price_asc' | 'price_desc' | 'duration_asc' | 'duration_desc';
const isComputed = (sort: CourseQuery['sort']): sort is ComputedSort =>
  sort.startsWith('price_') || sort.startsWith('duration_');

const orderBy: Record<
  Exclude<CourseQuery['sort'], ComputedSort>,
  Prisma.CourseOrderByWithRelationInput[]
> = {
  popular: [{ enrollmentCount: 'desc' }, { ratingAvg: 'desc' }, { id: 'asc' }],
  rating: [{ ratingAvg: 'desc' }, { ratingCount: 'desc' }, { id: 'asc' }],
  recent: [{ createdAt: 'desc' }, { id: 'desc' }],
  title: [{ title: 'asc' }, { id: 'asc' }],
  // L'ordre de l'énumération va du débutant à l'expert.
  level: [{ level: 'asc' }, { title: 'asc' }, { id: 'asc' }],
};

/**
 * Identifiants d'une page triée par durée ou par prix de l'heure. Les formations sans
 * prix (« Non défini ») ou sans durée restent à la fin dans les deux sens.
 */
async function computedPage(
  where: Prisma.CourseWhereInput,
  sort: ComputedSort,
  skip: number,
  take: number,
): Promise<number[]> {
  const rows = await db.course.findMany({
    where,
    select: {
      id: true,
      showPriceInLists: true,
      instructor: { select: { hourlyRateAr: true } },
      modules: {
        select: { hourlyRateAr: true, lessons: { select: { durationMinutes: true } } },
      },
    },
  });
  const direction = sort.endsWith('_asc') ? 1 : -1;
  return rows
    .map(({ id, showPriceInLists, instructor, modules }) => {
      const minutes = modules
        .flatMap((m) => m.lessons)
        .reduce((total, lesson) => total + lesson.durationMinutes, 0);
      // Un prix masqué ne doit pas se deviner à l'ordre de la liste.
      const value = !sort.startsWith('price_')
        ? minutes
        : showPriceInLists
          ? hourlyAverage(modules, instructor.hourlyRateAr)
          : 0;
      return { id, value };
    })
    .sort(
      (a, b) =>
        Number(!a.value) - Number(!b.value) || direction * (a.value - b.value) || a.id - b.id,
    )
    .slice(skip, skip + take)
    .map((row) => row.id);
}

async function pageOfCourses(where: Prisma.CourseWhereInput, query: CourseQuery) {
  const skip = (query.page - 1) * query.pageSize;
  const { sort, pageSize: take } = query;
  if (!isComputed(sort)) {
    return db.course.findMany({
      where,
      include: courseCardInclude,
      orderBy: orderBy[sort],
      skip,
      take,
    });
  }
  const ids = await computedPage(where, sort, skip, take);
  const courses = await db.course.findMany({
    where: { id: { in: ids } },
    include: courseCardInclude,
  });
  return courses.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
}

export async function listCourses(query: CourseQuery): Promise<CourseList> {
  const words = normalize(query.q ?? '')
    .split(' ')
    .filter(Boolean)
    .slice(0, 8);
  const where: Prisma.CourseWhereInput = {
    ...listed,
    level: query.level,
    category: query.category ? { slug: query.category } : undefined,
    AND: words.map((word) => ({ searchText: { contains: escapeLike(word) } })),
  };
  const [total, courses] = await Promise.all([
    db.course.count({ where }),
    pageOfCourses(where, query),
  ]);
  return { items: courses.map(toCourseCard), total, page: query.page, pageSize: query.pageSize };
}

/** « % » et « _ » saisis par l'utilisateur ne doivent pas agir comme des jokers SQL. */
const escapeLike = (value: string) => value.replace(/[\\%_]/g, '\\$&');

const toReview = (review: {
  id: number;
  rating: number;
  comment: string;
  updatedAt: Date;
  user: { name: string; avatarKey: string | null };
}): Review => ({
  id: review.id,
  userName: review.user.name,
  userAvatarUrl: avatarUrl(review.user.avatarKey),
  rating: review.rating,
  comment: review.comment,
  updatedAt: review.updatedAt.toISOString(),
});

const reviewInclude = { user: { select: { name: true, avatarKey: true } } } as const;

export async function getCourse(slug: string, user: User | null): Promise<CourseDetail> {
  const course = await db.course.findUnique({
    where: { slug },
    include: {
      ...courseCardInclude,
      instructor: {
        select: {
          name: true,
          headline: true,
          hourlyRateAr: true,
          avatarKey: true,
          _count: { select: { courses: { where: listed } } },
        },
      },
    },
  });
  if (!course || course.deletedAt) throw notFound('Formation introuvable.');

  const canEdit = !!user && (user.role === 'ADMIN' || course.instructorId === user.id);
  const enrollment =
    user?.role === 'STUDENT' ? await enrollmentState(db, user.id, course.id) : null;
  // Un brouillon (ou un cours retiré) reste visible de son auteur et des inscrits.
  const hidden = !course.published || !!course.suspendedAt;
  if (hidden && !canEdit && !enrollment) throw notFound('Formation introuvable.');

  const sessions = enrollment
    ? await db.studySession.findMany({ where: { enrollmentId: enrollment.id } })
    : null;

  const [reviews, mine] = await Promise.all([
    db.review.findMany({
      where: { courseId: course.id },
      include: reviewInclude,
      orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
      take: 12,
    }),
    user
      ? db.review.findUnique({
          where: { userId_courseId: { userId: user.id, courseId: course.id } },
          include: reviewInclude,
        })
      : null,
  ]);

  return {
    ...toCourseCard(course),
    price: publicPrice(course),
    hourlyPriceShown: course.showPriceInLists,
    estimatedHourly: estimatedHourly(course.modules, course.instructor.hourlyRateAr),
    billing: enrollment
      ? courseBilling(
          course,
          await db.enrollment.findUniqueOrThrow({
            where: { id: enrollment.id },
            include: billingInclude,
          }),
        )
      : null,
    studySeconds: sessions ? totalSeconds(sessions, new Date()) : null,
    description: course.description,
    language: course.language,
    outcomes: course.outcomes,
    skills: course.skills,
    prerequisites: course.prerequisites,
    deliverable: course.deliverable,
    published: course.published,
    updatedAt: course.updatedAt.toISOString(),
    instructor: {
      id: course.instructorId,
      name: course.instructor.name,
      headline: course.instructor.headline,
      courseCount: course.instructor._count.courses,
      avatarUrl: avatarUrl(course.instructor.avatarKey),
    },
    modules: publicModules(course),
    reviews: reviews.map(toReview),
    enrollment: enrollment?.state ?? null,
    myReview: mine ? toReview(mine) : null,
    canEdit,
    certificateEnabled: course.certificateEnabled,
    suspended: !!course.suspendedAt,
    canReactivate:
      !!course.suspendedAt &&
      !!user &&
      canEdit &&
      (user.role === 'ADMIN' || course.suspendedById === user.id),
  };
}

/** Verrou de ligne : les compteurs d'un cours sont recalculés une transaction à la fois. */
async function lockCourse(tx: Tx, courseId: number) {
  await tx.$queryRaw`SELECT id FROM courses WHERE id = ${courseId} FOR UPDATE`;
}

export async function enroll(slug: string, userId: number): Promise<{ created: boolean }> {
  const course = await db.course.findUnique({ where: { slug }, select: { id: true } });
  if (!course) throw notFound('Formation introuvable.');

  return db.$transaction(async (tx) => {
    await lockCourse(tx, course.id);
    const existing = await tx.enrollment.findUnique({
      where: { userId_courseId: { userId, courseId: course.id } },
      select: { id: true },
    });
    if (existing) return { created: false };

    const current = await tx.course.findUnique({
      where: { id: course.id },
      select: { published: true, suspendedAt: true, deletedAt: true },
    });
    if (!current?.published || current.suspendedAt || current.deletedAt) {
      throw notFound('Formation introuvable.');
    }

    await tx.enrollment.create({ data: { userId, courseId: course.id } });
    await tx.course.update({
      where: { id: course.id },
      // updatedAt est conservé : une inscription ne modifie pas le contenu.
      data: { enrollmentCount: { increment: 1 }, updatedAt: await updatedAt(tx, course.id) },
    });
    return { created: true };
  });
}

async function updatedAt(tx: Tx, courseId: number): Promise<Date> {
  const course = await tx.course.findUniqueOrThrow({
    where: { id: courseId },
    select: { updatedAt: true },
  });
  return course.updatedAt;
}

export async function saveReview(slug: string, userId: number, input: ReviewInput): Promise<void> {
  const course = await db.course.findUnique({ where: { slug }, select: { id: true } });
  if (!course) throw notFound('Formation introuvable.');
  const courseId = course.id;

  await db.$transaction(async (tx) => {
    await assertOpen(tx, courseId, userId);
    await lockCourse(tx, courseId);
    const enrolled = await tx.enrollment.findUnique({
      where: { userId_courseId: { userId, courseId } },
      select: { id: true },
    });
    if (!enrolled) throw forbidden('Inscrivez-vous à la formation pour donner votre avis.');

    const data = { rating: input.rating, comment: input.comment ?? '' };
    await tx.review.upsert({
      where: { userId_courseId: { userId, courseId } },
      create: { userId, courseId, ...data },
      update: data,
    });
    await refreshRating(tx, courseId);
  });
}

export async function refreshRating(tx: Tx, courseId: number): Promise<void> {
  const stats = await tx.review.aggregate({
    where: { courseId },
    _avg: { rating: true },
    _count: true,
  });
  await tx.course.update({
    where: { id: courseId },
    data: {
      ratingAvg: stats._avg.rating ?? 0,
      ratingCount: stats._count,
      updatedAt: await updatedAt(tx, courseId),
    },
  });
}
