/** Prix d'une formation : un tarif horaire par module, sinon celui du formateur. */
import type { EstimatedHourly, PriceSummary } from '@formeo/shared';

interface PricedModule {
  hourlyRateAr: number | null;
  lessons: { durationMinutes: number }[];
}

/** Un module dont on sait quelles leçons un apprenant a terminées. */
interface FollowedModule extends PricedModule {
  lessons: { id: number; durationMinutes: number }[];
}

export function modulePrice(module: PricedModule, defaultRateAr: number | null) {
  const minutes = module.lessons.reduce((total, lesson) => total + lesson.durationMinutes, 0);
  const hourlyRateAr = module.hourlyRateAr ?? defaultRateAr;
  return {
    minutes,
    ownRateAr: module.hourlyRateAr,
    hourlyRateAr,
    priceAr: hourlyRateAr && minutes ? Math.round((hourlyRateAr * minutes) / 60) : null,
  };
}

const UNDEFINED_PRICE: PriceSummary = { totalAr: null, hourlyMinAr: null, hourlyMaxAr: null };

/** « Non défini » tant qu'un module qui dure n'a aucun tarif : le total serait faux. */
export function priceSummary(modules: PricedModule[], defaultRateAr: number | null): PriceSummary {
  const timed = modules.map((m) => modulePrice(m, defaultRateAr)).filter((m) => m.minutes > 0);
  if (!timed.length || timed.some((m) => m.priceAr === null)) return UNDEFINED_PRICE;
  const rates = timed.map((m) => m.hourlyRateAr!);
  return {
    totalAr: timed.reduce((total, m) => total + m.priceAr!, 0),
    hourlyMinAr: Math.min(...rates),
    hourlyMaxAr: Math.max(...rates),
  };
}

/** Le prix d'une heure à écrire sous le total : le tarif commun, sinon la moyenne. */
export function estimatedHourly(
  modules: PricedModule[],
  defaultRateAr: number | null,
): EstimatedHourly | null {
  const { hourlyMinAr, hourlyMaxAr } = priceSummary(modules, defaultRateAr);
  if (!hourlyMinAr) return null;
  const average = hourlyMinAr !== hourlyMaxAr;
  return {
    rateAr: average ? Math.round(hourlyAverage(modules, defaultRateAr)) : hourlyMinAr,
    average,
  };
}

/** Durée prévue, avancement et prix estimé d'une formation pour un apprenant. */
export function courseEstimate(
  modules: FollowedModule[],
  defaultRateAr: number | null,
  doneLessonIds: Iterable<number>,
): { doneMinutes: number; totalMinutes: number; totalAr: number | null } {
  const done = new Set(doneLessonIds);
  const minutes = (list: FollowedModule[]) =>
    list.reduce((total, m) => total + modulePrice(m, null).minutes, 0);
  return {
    doneMinutes: minutes(
      modules.map((m) => ({ ...m, lessons: m.lessons.filter((l) => done.has(l.id)) })),
    ),
    totalMinutes: minutes(modules),
    totalAr: priceSummary(modules, defaultRateAr).totalAr,
  };
}

/** Prix moyen d'une heure, pour trier ; 0 quand il n'est pas défini. */
export function hourlyAverage(modules: PricedModule[], defaultRateAr: number | null): number {
  const { totalAr } = priceSummary(modules, defaultRateAr);
  const minutes = modules.reduce((total, m) => total + modulePrice(m, null).minutes, 0);
  return totalAr && minutes ? (totalAr * 60) / minutes : 0;
}
