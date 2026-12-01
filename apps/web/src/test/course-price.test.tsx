import type { ModuleOutline } from '@formeo/shared';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { CoursePrice } from '../components/CoursePrice';

afterEach(cleanup);

const module = (id: number, hours: number, rate: number | null): ModuleOutline => ({
  id,
  title: `Module ${id}`,
  description: '',
  lessons: [{ id, title: 'Leçon', type: 'READING', durationMinutes: hours * 60 }],
  ownRateAr: rate,
  hourlyRateAr: rate,
  priceAr: rate === null ? null : rate * hours,
});

describe('prix sur la fiche d’une formation', () => {
  it('affiche le prix par heure, et le total estimatif seulement après un clic', () => {
    const { container } = render(
      <CoursePrice
        showHourly
        perHour={null}
        price={{ totalAr: 140_000, hourlyMinAr: 10_000, hourlyMaxAr: 20_000 }}
        modules={[module(1, 6, 10_000), module(2, 4, 20_000)]}
      />,
    );
    expect(screen.getByText(/10\s000 – 20\s000\sAr \/ heure/)).toBeTruthy();
    expect(container.textContent).not.toMatch(/140\s000/);

    fireEvent.click(screen.getByRole('button', { name: 'Voir le prix total estimatif' }));
    expect(screen.getByText(/140\s000\sAr au total \(estimation\)/)).toBeTruthy();
    expect(container.textContent).toMatch(/pour 10 h/);
    // Le détail suit les tarifs de chaque module.
    const lines = screen.getAllByRole('listitem').map((item) => item.textContent);
    expect(lines[0]).toMatch(/Module 1.*60\s000/);
    expect(lines[1]).toMatch(/Module 2.*80\s000/);

    fireEvent.click(screen.getByRole('button', { name: 'Masquer le prix total estimatif' }));
    expect(container.textContent).not.toMatch(/140\s000/);
  });

  it('indique « Non défini » sans aucun tarif, sans bouton', () => {
    render(
      <CoursePrice
        showHourly
        perHour={null}
        price={{ totalAr: null, hourlyMinAr: null, hourlyMaxAr: null }}
        modules={[module(1, 2, null)]}
      />,
    );
    expect(screen.getByText('Non défini')).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('masqué par le créateur : aucun prix par heure, seul le total estimatif à la demande', () => {
    const hidden = { ...module(1, 6, null), priceAr: null };
    const { container } = render(
      <CoursePrice
        showHourly={false}
        perHour={{ rateAr: 12_000, average: false }}
        price={{ totalAr: 140_000, hourlyMinAr: null, hourlyMaxAr: null }}
        modules={[hidden]}
      />,
    );
    // Avant le clic : ni total ni prix par heure.
    expect(container.textContent).not.toMatch(/heure|Non défini|12\s000/);

    fireEvent.click(screen.getByRole('button', { name: 'Voir le prix total estimatif' }));
    expect(screen.getByText(/140\s000\sAr au total \(estimation\)/)).toBeTruthy();
    expect(screen.queryByRole('list')).toBeNull();
    // Sous le total, le prix de l'heure.
    expect(container.textContent).toMatch(/\(estimation\)soit 12\s000\sAr \/ heure/);
    expect(container.textContent).not.toMatch(/en moyenne/);
  });

  it('précise « en moyenne » quand les modules n’ont pas le même tarif', () => {
    const { container } = render(
      <CoursePrice
        showHourly
        perHour={{ rateAr: 14_000, average: true }}
        price={{ totalAr: 140_000, hourlyMinAr: 10_000, hourlyMaxAr: 20_000 }}
        modules={[module(1, 6, 10_000), module(2, 4, 20_000)]}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Voir le prix total estimatif' }));
    expect(container.textContent).toMatch(/soit 14\s000\sAr \/ heure en moyenne/);
  });

  it('masqué et sans total défini : rien ne s’affiche', () => {
    const { container } = render(
      <CoursePrice
        showHourly={false}
        perHour={null}
        price={{ totalAr: null, hourlyMinAr: null, hourlyMaxAr: null }}
        modules={[module(1, 2, null)]}
      />,
    );
    expect(container.textContent).toBe('');
  });
});
