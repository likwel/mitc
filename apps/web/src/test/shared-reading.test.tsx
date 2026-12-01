import { LEVELS } from '@formeo/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { CourseCard } from '../components/CourseCard';
import { formatHourlyPrice } from '../lib/format';
import { levelThemes } from '../lib/levels';
import { rangeFor, selectionIn } from '../lib/text-range';

describe('prix dans la liste des formations', () => {
  const course = {
    id: 1,
    slug: 'sql',
    title: 'SQL',
    subtitle: 'Interroger',
    level: 'EXPERT' as const,
    category: { slug: 'data-analyst', name: 'Data Analyst' },
    instructorAvatarUrl: null,
    instructorName: 'Prof',
    ratingAvg: 0,
    ratingCount: 0,
    enrollmentCount: 0,
    moduleCount: 1,
    lessonCount: 3,
    durationMinutes: 30 * 60,
    sessionCount: 10,
    price: null,
  };
  const price = { totalAr: 360_000, hourlyMinAr: 12_000, hourlyMaxAr: 12_000 };
  const card = (value: typeof course | (Omit<typeof course, 'price'> & { price: typeof price })) =>
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <CourseCard course={value} />
        </MemoryRouter>
      </QueryClientProvider>,
    );

  it('ne montre aucun prix quand le créateur ne le demande pas', () => {
    const { container } = card(course);
    expect(container.textContent).not.toMatch(/Prix|Ar|Non défini/);
  });

  it('affiche le prix par heure, jamais le prix total, quand il est demandé', () => {
    const { container } = card({ ...course, price });
    expect(screen.getByText(/12\s000\sAr \/ heure/)).toBeTruthy();
    expect(container.textContent).not.toMatch(/360\s000/);
  });

  it('distingue le niveau par la couleur du fond', () => {
    const { container } = card(course);
    expect(container.querySelector('[data-level="EXPERT"]')).toBeTruthy();
    const backgrounds = LEVELS.map((level) => levelThemes[level].from);
    expect(new Set(backgrounds).size).toBe(LEVELS.length);
  });

  it('affiche « Non défini » ou une fourchette selon les tarifs des modules', () => {
    const none = { totalAr: null, hourlyMinAr: null, hourlyMaxAr: null };
    expect(formatHourlyPrice(none)).toBe('Non défini');
    expect(formatHourlyPrice(null)).toBe('Non défini');
    expect(formatHourlyPrice({ ...price, hourlyMaxAr: 20_000 })).toMatch(
      /^12\s000 – 20\s000\sAr \/ heure$/,
    );
  });
});

describe('surlignage partagé', () => {
  it('retrouve chez le suiveur le passage choisi, même à travers plusieurs balises', () => {
    const page = () => {
      const root = document.createElement('div');
      root.innerHTML = '<h2>Excel</h2><p>La fonction <strong>RECHERCHEX</strong> cherche.</p>';
      document.body.append(root);
      return root;
    };
    const mine = page();
    const range = document.createRange();
    range.setStart(mine.querySelector('p')!.firstChild!, 3);
    range.setEnd(mine.querySelector('strong')!.firstChild!, 6);
    window.getSelection()!.removeAllRanges();
    window.getSelection()!.addRange(range);

    const offsets = selectionIn(mine)!;
    expect(rangeFor(page(), offsets)!.toString()).toBe('fonction RECHER');
  });
});
