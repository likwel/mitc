import type { StudyTiming } from '@formeo/shared';
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { TimingReport } from '../components/TimingDetails';
import { formatSpent, homePath, safeRedirect } from '../lib/format';

afterEach(cleanup);

const timing: StudyTiming = {
  totalSeconds: 3900,
  finalSeconds: 3720,
  completedAt: '2026-11-30T10:00:00.000Z',
  otherSeconds: 42,
  lessons: [
    { lessonId: 1, title: 'Les balises', moduleTitle: 'HTML', seconds: 754 },
    { lessonId: null, title: 'Ancienne leçon', moduleTitle: null, seconds: 8 },
  ],
  steps: [
    {
      id: 2,
      lessonTitle: 'Les balises',
      startedAt: '2026-11-30T09:00:00.000Z',
      endedAt: '2026-11-30T09:12:34.000Z',
      seconds: 754,
      exit: 'LEAVE',
    },
    {
      id: 1,
      lessonTitle: 'Ancienne leçon',
      startedAt: '2026-11-29T09:00:00.000Z',
      endedAt: '2026-11-29T09:00:08.000Z',
      seconds: 8,
      exit: null,
    },
  ],
  stepCount: 2,
};

describe('détail du temps', () => {
  it('montre le cumul, le temps final, chaque leçon et le journal', () => {
    const { container } = render(<TimingReport timing={timing} />);
    expect(screen.getByText('1 h 05')).toBeTruthy();
    expect(screen.getByText('1 h 02')).toBeTruthy();
    const rows = screen.getAllByRole('row').map((row) => row.textContent);
    expect(rows[1]).toMatch(/Les balises.*HTML.*12 min 34 s/);
    expect(rows[2]).toMatch(/Leçon supprimée.*8 s/);
    expect(rows[3]).toMatch(/sans détail par leçon.*42 s/);
    const steps = within(screen.getByRole('list', { name: 'Journal des étapes' })).getAllByRole(
      'listitem',
    );
    expect(steps[0]!.textContent).toMatch(/Sortie de la formation/);
    expect(steps[1]!.textContent).toMatch(/En cours/);
    expect(container.textContent).toMatch(/Formation terminée le/);
  });

  it('avant la fin, le temps final n’est pas encore donné', () => {
    render(
      <TimingReport
        timing={{
          ...timing,
          finalSeconds: null,
          completedAt: null,
          lessons: [],
          steps: [],
          otherSeconds: 0,
          stepCount: 0,
        }}
      />,
    );
    expect(screen.getByText('À la fin')).toBeTruthy();
    expect(screen.getByText('Aucun temps enregistré pour l’instant.')).toBeTruthy();
    expect(screen.queryByRole('list')).toBeNull();
  });

  it('écrit les durées courtes à la seconde', () => {
    expect([0, 59, 60, 605, 3600, 3725].map(formatSpent)).toEqual([
      '0 s',
      '59 s',
      '1 min 00 s',
      '10 min 05 s',
      '1 h',
      '1 h 02',
    ]);
  });

  it('n’envoie vers « Mes formations » que les apprenants', () => {
    expect(homePath('STUDENT')).toBe('/mes-formations');
    expect([homePath('INSTRUCTOR'), homePath('ADMIN')]).toEqual(['/studio', '/studio']);
    expect(safeRedirect(null, homePath('ADMIN'))).toBe('/studio');
    expect(safeRedirect('//ailleurs.example', homePath('ADMIN'))).toBe('/studio');
    expect(safeRedirect('/formations/sql', homePath('ADMIN'))).toBe('/formations/sql');
  });
});
