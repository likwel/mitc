import type { QueryClient } from '@tanstack/react-query';

/** Un règlement change les montants partout où ils paraissent. */
export const refreshPayments = (client: QueryClient) =>
  Promise.all(
    ['payments-dashboard', 'learners', 'enrollments', 'course', 'learn', 'classroom'].map((key) =>
      client.invalidateQueries({ queryKey: [key] }),
    ),
  );

/** Haut d'axe rond, juste au-dessus de la plus grande valeur. */
export function niceMax(value: number): number {
  if (value <= 0) return 1000;
  const magnitude = 10 ** Math.floor(Math.log10(value));
  return [1, 2, 2.5, 5, 10].map((step) => step * magnitude).find((top) => top >= value)!;
}

/** Repère d'axe : en entier sous 10 000, sinon en milliers ou millions. */
export function axisLabel(value: number): string {
  if (value >= 1_000_000) return `${(value / 1_000_000).toLocaleString('fr-FR')} M`;
  if (value >= 10_000) return `${(value / 1000).toLocaleString('fr-FR')} k`;
  return value.toLocaleString('fr-FR');
}

/** « 2026-12 » → « déc. » ou « décembre 2026 ». */
export const monthName = (month: string, long = false) =>
  new Date(`${month}-01T12:00:00Z`).toLocaleDateString('fr-FR', {
    month: long ? 'long' : 'short',
    ...(long && { year: 'numeric' }),
    timeZone: 'UTC',
  });
