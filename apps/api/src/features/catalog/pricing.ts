/** Prix d'une formation : un tarif horaire par module, sinon celui du formateur. */
import type { PriceSummary } from '@formeo/shared';

interface PricedModule {
  hourlyRateAr: number | null;
  lessons: { durationMinutes: number }[];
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

/** Prix moyen d'une heure, pour trier ; 0 quand il n'est pas défini. */
export function hourlyAverage(modules: PricedModule[], defaultRateAr: number | null): number {
  const { totalAr } = priceSummary(modules, defaultRateAr);
  const minutes = modules.reduce((total, m) => total + modulePrice(m, null).minutes, 0);
  return totalAr && minutes ? (totalAr * 60) / minutes : 0;
}
