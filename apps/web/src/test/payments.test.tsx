import { paymentStatus, type PaymentAccount, type PaymentDashboard } from '@formeo/shared';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MethodBars, MonthlyColumns } from '../components/PaymentCharts';
import { PaymentReport } from '../components/PaymentsDialog';
import { axisLabel, monthName, niceMax } from '../lib/payments';
import { billing } from './billing';

afterEach(cleanup);

describe('situation de paiement', () => {
  it('distingue l’impayé, le compte à jour, le soldé et le tarif inconnu', () => {
    expect(paymentStatus(billing())).toBe('LATE');
    const current = billing({ billedAr: 6000, paidAr: 6000, lateAr: 0 });
    expect(paymentStatus(current)).toBe('OPEN');
    // Une avance couvre l'estimation et le temps passé.
    expect(paymentStatus({ ...current, paidAr: 18_000 })).toBe('PAID');
    // Terminée, elle est soldée dès que le facturé est réglé, même sous l'estimation.
    expect(paymentStatus({ ...current, completed: true })).toBe('PAID');
    expect(paymentStatus({ ...current, totalAr: null })).toBe('UNPRICED');
    expect(paymentStatus(billing({ billedAr: null, lateAr: null }))).toBe('UNPRICED');
  });
});

const module = (patch: Partial<PaymentAccount['modules'][number]>) => ({
  moduleId: 1,
  title: 'Requêtes',
  estimatedMinutes: 60,
  priceAr: 12_000,
  billedSeconds: 5400,
  billedAr: 18_000,
  paidAr: 5000,
  payableAr: 13_000,
  finished: false,
  status: 'PARTIAL' as const,
  ...patch,
});

const account: PaymentAccount = {
  learnerName: 'Fanja',
  courseTitle: 'SQL',
  billing: billing(),
  creditAr: 0,
  payableAr: 19_000,
  modules: [
    module({}),
    module({
      moduleId: 2,
      title: 'Jointures',
      estimatedMinutes: 30,
      priceAr: 6000,
      billedSeconds: 600,
      billedAr: 2000,
      paidAr: 0,
      payableAr: 6000,
      finished: true,
      status: 'UNPAID',
    }),
  ],
  records: [
    {
      id: 1,
      moduleTitle: 'Requêtes',
      amountAr: 5000,
      method: 'CASH',
      reference: 'R-1',
      paidOn: '2026-12-01',
      recordedBy: 'Njara',
      cancelledAt: null,
    },
    {
      id: 2,
      moduleTitle: null,
      amountAr: 900,
      method: 'MOBILE_MONEY',
      reference: '',
      paidOn: '2026-11-30',
      recordedBy: 'Njara',
      cancelledAt: '2026-11-30T10:00:00.000Z',
    },
  ],
};
const lines = () =>
  within(screen.getByRole('list', { name: 'Paiement par module' })).getAllByRole('listitem');

describe('compte d’une inscription', () => {
  it('compare le temps passé à l’estimation, module par module', () => {
    const { container } = render(<PaymentReport account={account} />);
    expect(container.textContent).toMatch(/Estimation18\s000\sAr/);
    expect(container.textContent).toMatch(/Facturé à ce jour20\s000\sArpour 1 h 40 passées/);
    expect(container.textContent).toMatch(/Estimation dépassée de 2\s000\sAr\./);
    expect(screen.getByRole('meter').getAttribute('aria-valuetext')).toBe(
      '1 h 40 passées sur 1 h 30 prévues',
    );
    // Au-delà : « + » ; en deçà, une fois le module terminé : « − ».
    expect(lines()[0]!.textContent).toMatch(/Prévu1 h · 12\s000\sAr/);
    expect(lines()[0]!.textContent).toMatch(/Réalisé1 h 30 · 18\s000\sAr\+6\s000\sAr/);
    expect(lines()[1]!.textContent).toMatch(/Réalisé10 min 00 s · 2\s000\sAr−4\s000\sAr/);
    // L'apprenant consulte : aucun bouton pour encaisser ou annuler.
    expect(screen.queryByRole('button')).toBeNull();
    expect(container.textContent).toMatch(/Mettez la formation en pause/);
  });

  it('annonce le montant final et le trop-perçu d’une formation terminée', () => {
    const done = {
      ...account,
      billing: billing({ completed: true, billedAr: 12_000, paidAr: 15_000, lateAr: 0 }),
    };
    const { container } = render(<PaymentReport account={done} />);
    expect(container.textContent).toMatch(/Montant final12\s000\sAr/);
    expect(container.textContent).toMatch(/6\s000\sAr de moins que l’estimation/);
    expect(container.textContent).toMatch(/Trop-perçu : 3\s000\sAr/);
  });

  it('laisse le formateur encaisser et annuler', () => {
    const pay = vi.fn();
    const revoke = vi.fn();
    render(<PaymentReport account={account} onPay={pay} onRevoke={revoke} />);
    fireEvent.click(screen.getByRole('button', { name: 'Encaisser pour Jointures' }));
    expect(pay).toHaveBeenLastCalledWith(account.modules[1]);
    fireEvent.click(screen.getByRole('button', { name: 'Encaisser pour la formation' }));
    expect(pay).toHaveBeenLastCalledWith(null);
    // Seul le règlement actif s'annule.
    fireEvent.click(screen.getByRole('button', { name: 'Annuler' }));
    expect(revoke).toHaveBeenCalledWith(account.records[0]);
  });
});

const months: PaymentDashboard['months'] = [
  { month: '2026-07', amountAr: 0, count: 0 },
  { month: '2026-08', amountAr: 40_000, count: 2 },
  { month: '2026-09', amountAr: 0, count: 0 },
  { month: '2026-10', amountAr: 0, count: 0 },
  { month: '2026-11', amountAr: 80_000, count: 3 },
  { month: '2026-12', amountAr: 20_000, count: 1 },
];

describe('graphiques des règlements', () => {
  it('arrondit le haut de l’axe et abrège les repères', () => {
    expect([0, 900, 80_000, 126_000, 2_400_000].map(niceMax)).toEqual([
      1000, 1000, 100_000, 200_000, 2_500_000,
    ]);
    // L'espace des milliers est une espace fine.
    expect([0, 5000, 50_000, 2_500_000].map((n) => axisLabel(n).replace(/\s/g, ' '))).toEqual([
      '0',
      '5 000',
      '50 k',
      '2,5 M',
    ]);
    expect(monthName('2026-12', true)).toBe('décembre 2026');
  });

  it('trace une colonne par mois, avec info au survol et tableau', () => {
    render(<MonthlyColumns months={months} />);
    const columns = within(
      screen.getByRole('list', { name: 'Montant encaissé chaque mois' }),
    ).getAllByRole('button');
    expect(columns).toHaveLength(6);
    expect(columns[4]!.getAttribute('aria-label')).toMatch(
      /novembre 2026 : 80\s000\sAr, 3 règlements/,
    );
    expect((columns[4]!.firstElementChild as HTMLElement).style.height).toBe('80%');
    fireEvent.focus(columns[1]!);
    expect(screen.getByRole('tooltip').textContent).toMatch(/40\s000\sAr.*août 2026 · 2/);

    fireEvent.click(screen.getByRole('button', { name: 'Voir le tableau' }));
    expect(screen.getAllByRole('row')).toHaveLength(7);
    expect(screen.queryByRole('list')).toBeNull();
  });

  it('dit quand il n’y a rien à tracer, et montre chaque moyen', () => {
    render(<MonthlyColumns months={months.map((m) => ({ ...m, amountAr: 0 }))} />);
    expect(screen.getByText('Aucun encaissement sur ces six mois.')).toBeTruthy();
    cleanup();
    const { container } = render(
      <MethodBars
        methods={[
          { method: 'CASH', amountAr: 100_000, count: 4 },
          { method: 'CHECK', amountAr: 0, count: 0 },
        ]}
      />,
    );
    expect(container.textContent).toMatch(/Espèces · 4 règlements100\s000\sAr/);
    expect(container.textContent).toMatch(/Chèque · 0 règlement0\sAr/);
  });
});
