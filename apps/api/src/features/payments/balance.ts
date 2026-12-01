/**
 * Facturation d'une inscription, sans accès à la base : le temps passé sur chaque module, à son
 * tarif, puis la répartition des règlements. Un règlement désigne un module ; sinon (ou au-delà
 * de ce que ce module peut recevoir) il couvre d'abord ce qui est facturé, dans l'ordre du
 * programme, puis ce qui reste prévu. Le surplus est un trop-perçu.
 */
import type { Billing, ModuleBalance, ModulePaymentStatus } from '@formeo/shared';
import { courseEstimate, modulePrice } from '../catalog/pricing.js';

export interface BalanceModule {
  id: number;
  title: string;
  hourlyRateAr: number | null;
  lessons: { id: number; durationMinutes: number }[];
}

/** Ce qu'un apprenant a fait et réglé. */
export interface Followed {
  doneLessonIds: Iterable<number>;
  /** Secondes facturées par module. */
  seconds: Map<number, number>;
  completed: boolean;
  payments: { moduleId: number | null; amountAr: number }[];
}

export const amountFor = (seconds: number, hourlyRateAr: number | null) =>
  seconds === 0 ? 0 : hourlyRateAr ? Math.round((hourlyRateAr * seconds) / 3600) : null;

function statusOf(line: {
  rated: boolean;
  billedAr: number | null;
  paidAr: number;
  completed: boolean;
}): ModulePaymentStatus {
  const { rated, billedAr, paidAr, completed } = line;
  if (!rated || billedAr === null) return 'UNPRICED';
  if (paidAr < billedAr) return paidAr ? 'PARTIAL' : 'UNPAID';
  if (!paidAr) return 'NONE';
  return !completed && paidAr > billedAr ? 'ADVANCE' : 'PAID';
}

export function moduleBalances(
  modules: BalanceModule[],
  defaultRateAr: number | null,
  followed: Followed,
): { modules: ModuleBalance[]; creditAr: number; payableAr: number | null } {
  const { seconds, completed, payments } = followed;
  const done = new Set(followed.doneLessonIds);
  const lines = modules.map((module) => {
    const { minutes, hourlyRateAr, priceAr } = modulePrice(module, defaultRateAr);
    const billedSeconds = seconds.get(module.id) ?? 0;
    const billedAr = amountFor(billedSeconds, hourlyRateAr);
    // Terminée, le facturé fait foi ; en cours, on peut régler d'avance jusqu'à l'estimation.
    const capacity = completed
      ? billedAr
      : billedAr === null || priceAr === null
        ? null
        : Math.max(priceAr, billedAr);
    return {
      module,
      rated: !!hourlyRateAr,
      estimatedMinutes: minutes,
      priceAr,
      billedSeconds,
      billedAr,
      capacity,
      paidAr: 0,
    };
  });

  let pool = 0;
  const byId = new Map(lines.map((line) => [line.module.id, line]));
  for (const payment of payments) {
    const line = payment.moduleId === null ? undefined : byId.get(payment.moduleId);
    if (!line) {
      pool += payment.amountAr;
      continue;
    }
    // Sans borne connue, le module garde tout ce qui lui est versé.
    const room = line.capacity === null ? payment.amountAr : line.capacity - line.paidAr;
    const taken = Math.max(0, Math.min(room, payment.amountAr));
    line.paidAr += taken;
    pool += payment.amountAr - taken;
  }
  for (const target of ['billedAr', 'capacity'] as const) {
    for (const line of lines) {
      const taken = Math.max(0, Math.min((line[target] ?? 0) - line.paidAr, pool));
      line.paidAr += taken;
      pool -= taken;
    }
  }

  const payable = lines.map((line) =>
    line.capacity === null ? null : Math.max(0, line.capacity - line.paidAr),
  );
  return {
    creditAr: pool,
    payableAr: payable.includes(null)
      ? null
      : Math.max(0, payable.reduce<number>((total, amount) => total + amount!, 0) - pool),
    modules: lines.map((line, i) => ({
      moduleId: line.module.id,
      title: line.module.title,
      estimatedMinutes: line.estimatedMinutes,
      priceAr: line.priceAr,
      billedSeconds: line.billedSeconds,
      billedAr: line.billedAr,
      paidAr: line.paidAr,
      payableAr: payable[i]!,
      finished: line.module.lessons.length > 0 && line.module.lessons.every((l) => done.has(l.id)),
      status: statusOf({ ...line, completed }),
    })),
  };
}

/** Prévu, facturé, réglé et impayé d'une inscription. */
export function billingOf(
  modules: BalanceModule[],
  defaultRateAr: number | null,
  followed: Followed,
): Billing {
  const done = [...followed.doneLessonIds];
  const lines = moduleBalances(modules, defaultRateAr, {
    ...followed,
    doneLessonIds: done,
  }).modules;
  const billedAr = lines.some((line) => line.billedAr === null)
    ? null
    : lines.reduce((total, line) => total + line.billedAr!, 0);
  return {
    ...courseEstimate(modules, defaultRateAr, done),
    billedSeconds: lines.reduce((total, line) => total + line.billedSeconds, 0),
    billedAr,
    paidAr: followed.payments.reduce((total, payment) => total + payment.amountAr, 0),
    lateAr:
      billedAr === null
        ? null
        : lines.reduce((total, l) => total + Math.max(0, l.billedAr! - l.paidAr), 0),
    completed: followed.completed,
  };
}
