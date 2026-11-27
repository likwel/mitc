import type { CourseCard, ModuleOutline } from '@formeo/shared';
import type { Prisma } from '../../generated/prisma/client.js';
import { modulePrice, priceSummary } from './pricing.js';

const byPosition = [
  { position: 'asc' },
  { id: 'asc' },
] satisfies Prisma.ModuleOrderByWithRelationInput[];

export const courseCardInclude = {
  category: { select: { slug: true, name: true } },
  instructor: { select: { name: true, hourlyRateAr: true } },
  modules: {
    orderBy: byPosition,
    include: {
      lessons: {
        orderBy: byPosition,
        select: { id: true, title: true, type: true, durationMinutes: true },
      },
    },
  },
} satisfies Prisma.CourseInclude;

export type CourseWithOutline = Prisma.CourseGetPayload<{ include: typeof courseCardInclude }>;

export function toCourseCard(course: CourseWithOutline): CourseCard {
  const lessons = course.modules.flatMap((module) => module.lessons);
  return {
    id: course.id,
    slug: course.slug,
    title: course.title,
    subtitle: course.subtitle,
    level: course.level,
    category: course.category,
    instructorName: course.instructor.name,
    ratingAvg: course.ratingAvg,
    ratingCount: course.ratingCount,
    enrollmentCount: course.enrollmentCount,
    moduleCount: course.modules.length,
    lessonCount: lessons.length,
    durationMinutes: lessons.reduce((total, lesson) => total + lesson.durationMinutes, 0),
    // Dans les listes, le prix n'apparaît que si le créateur l'a demandé.
    price: course.showPriceInLists ? coursePrice(course) : null,
    sessionCount: course.sessionCount,
  };
}

export const coursePrice = (course: CourseWithOutline) =>
  priceSummary(course.modules, course.instructor.hourlyRateAr);

export function toModuleOutlines(course: CourseWithOutline): ModuleOutline[] {
  return course.modules.map((module) => {
    const { id, title, description, lessons } = module;
    const { ownRateAr, hourlyRateAr, priceAr } = modulePrice(
      module,
      course.instructor.hourlyRateAr,
    );
    return { id, title, description, lessons, ownRateAr, hourlyRateAr, priceAr };
  });
}
