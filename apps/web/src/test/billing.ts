import type { Billing } from '@formeo/shared';

/** 90 minutes prévues pour 18 000 Ar ; 1 h 40 passées, 5 000 Ar réglés. */
export const billing = (patch: Partial<Billing> = {}): Billing => ({
  doneMinutes: 60,
  totalMinutes: 90,
  totalAr: 18_000,
  billedSeconds: 6000,
  billedAr: 20_000,
  paidAr: 5000,
  lateAr: 15_000,
  completed: false,
  ...patch,
});
