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
        price={{ totalAr: null, hourlyMinAr: null, hourlyMaxAr: null }}
        modules={[module(1, 2, null)]}
      />,
    );
    expect(screen.getByText('Non défini')).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });
});
