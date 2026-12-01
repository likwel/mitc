import type { CourseCard, ModuleOutline, PriceSummary } from '@formeo/shared';
import type { Prisma } from '../../generated/prisma/client.js';
import { avatarUrl } from '../../lib/avatar.js';
import { billingOf } from '../payments/balance.js';
import { followedFrom, type BillingRecord } from '../payments/followed.js';
import { modulePrice, priceSummary } from './pricing.js';

const byPosition = [
  { position: 'asc' },
  { id: 'asc' },
] satisfies Prisma.ModuleOrderByWithRelationInput[];

export const courseCardInclude = {
  category: { select: { slug: true, name: true } },
  instructor: { select: { name: true, hourlyRateAr: true, avatarKey: true } },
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
    instructorAvatarUrl: avatarUrl(course.instructor.avatarKey),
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

export const courseBilling = (course: CourseWithOutline, record: BillingRecord) =>
  billingOf(course.modules, course.instructor.hourlyRateAr, followedFrom(record));

/**
 * Sur la fiche, dans le lecteur et en salle de cours : le prix par heure n'est donné que si le
 * créateur l'affiche aussi dans les listes. Masqué, il ne quitte pas le serveur.
 */
export function publicPrice(course: CourseWithOutline): PriceSummary {
  const price = coursePrice(course);
  return course.showPriceInLists ? price : { ...price, hourlyMinAr: null, hourlyMaxAr: null };
}

export function publicModules(course: CourseWithOutline): ModuleOutline[] {
  const modules = toModuleOutlines(course);
  if (course.showPriceInLists) return modules;
  // Le prix d'un module, rapporté à sa durée, donnerait son tarif.
  return modules.map((module) => ({
    ...module,
    ownRateAr: null,
    hourlyRateAr: null,
    priceAr: null,
  }));
}

/** Tarifs complets, pour le studio. */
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
