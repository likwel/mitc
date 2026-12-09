import type { StudyTiming } from '@formeo/shared';
import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TimingButton, TimingReport } from '../components/TimingDetails';
import { formatSpent, homePath, safeRedirect } from '../lib/format';
import { createQueryClient } from '../lib/query-client';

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
  program: [
    { lessonId: 1, title: 'Les balises', moduleTitle: 'HTML' },
    { lessonId: 3, title: 'Les sélecteurs', moduleTitle: 'CSS' },
  ],
  sessions: [
    {
      id: 12,
      startedAt: '2026-11-30T11:00:00.000Z',
      endedAt: '2026-11-30T11:05:00.000Z',
      seconds: 300,
      inCall: false,
      running: true,
      manual: false,
      corrections: [],
    },
    {
      id: 11,
      startedAt: '2026-11-30T09:00:00.000Z',
      endedAt: '2026-11-30T10:00:00.000Z',
      seconds: 3600,
      inCall: true,
      running: false,
      manual: false,
      corrections: [
        {
          id: 1,
          beforeSeconds: 5400,
          afterSeconds: 3600,
          reason: 'Pause oubliée',
          authorName: 'Njara',
          createdAt: '2026-11-30T12:00:00.000Z',
        },
      ],
    },
  ],
  sessionCount: 2,
};

const sessionRows = () =>
  within(screen.getByRole('list', { name: 'Séances' })).getAllByRole('listitem');
const fill = (label: string, value: string) =>
  fireEvent.change(
    screen.getByRole(label === 'Motif' ? 'textbox' : 'spinbutton', { name: label }),
    {
      target: { value },
    },
  );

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
          sessions: [],
          sessionCount: 0,
        }}
      />,
    );
    expect(screen.getByText('À la fin')).toBeTruthy();
    expect(screen.getByText('Aucun temps enregistré pour l’instant.')).toBeTruthy();
    expect(screen.queryByRole('list')).toBeNull();
  });

  it('montre chaque séance et ses corrections, en lecture seule hors administration', () => {
    render(<TimingReport timing={timing} />);
    const [running, visio] = sessionRows();
    expect(running!.textContent).toMatch(/En cours.*5 min 00 s/);
    expect(running!.textContent).not.toMatch(/Visio/);
    expect(visio!.textContent).toMatch(/Visio.*1 h/);
    expect(visio!.textContent).toMatch(/par Njara : 1 h 30 → 1 h · Pause oubliée/);
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('l’administration corrige la durée d’une séance terminée, avec un motif', async () => {
    const correct = vi.fn().mockResolvedValue(undefined);
    render(<TimingReport timing={timing} correct={correct} />);
    const [running, visio] = sessionRows().map((row) =>
      within(row).getByRole<HTMLButtonElement>('button', { name: /Modifier la durée/ }),
    );
    expect(running!.disabled).toBe(true);
    fireEvent.click(visio!);
    expect(screen.getByRole<HTMLInputElement>('spinbutton', { name: 'Heures' }).value).toBe('1');
    fill('Heures', '0');
    fill('Minutes', '45');
    fill('Motif', '  Coupure de réseau ');
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer la durée' }));
    expect(correct).toHaveBeenCalledWith(11, { seconds: 2700, reason: 'Coupure de réseau' });
    await waitFor(() => expect(screen.queryByRole('form')).toBeNull());
  });

  it('garde la saisie et dit pourquoi quand la correction est refusée', async () => {
    const correct = vi.fn().mockRejectedValue(new Error('La séance ne peut pas finir plus tard.'));
    render(<TimingReport timing={timing} correct={correct} />);
    fireEvent.click(within(sessionRows()[1]!).getByRole('button', { name: /Modifier la durée/ }));
    fill('Heures', '12');
    fill('Minutes', '30');
    fill('Motif', 'Trop long');
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer la durée' }));
    expect(screen.getByRole('alert').textContent).toMatch(/12 h au plus/);
    expect(correct).not.toHaveBeenCalled();
    fill('Heures', '2');
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer la durée' }));
    expect(await screen.findByText('La séance ne peut pas finir plus tard.')).toBeTruthy();
    expect(screen.getByRole<HTMLInputElement>('textbox', { name: 'Motif' }).value).toBe(
      'Trop long',
    );
  });

  it('signale une séance ajoutée, et distingue son ajout de ses corrections', () => {
    const [, visio] = timing.sessions;
    const [correction] = visio!.corrections;
    render(
      <TimingReport
        timing={{
          ...timing,
          sessions: [
            {
              ...visio!,
              manual: true,
              corrections: [
                correction!,
                { ...correction!, id: 0, beforeSeconds: 0, afterSeconds: 5400, reason: 'En salle' },
              ],
            },
          ],
        }}
      />,
    );
    const text = sessionRows()[0]!.textContent;
    expect(text).toMatch(/Ajoutée.*Corrigée le .*1 h 30 → 1 h · Pause oubliée/);
    expect(text).toMatch(/Ajoutée le .* par Njara : 1 h 30 · En salle/);
    expect(screen.queryByRole('button', { name: 'Ajouter une séance' })).toBeNull();
  });

  it('l’administration ajoute une séance avec son début, même la première', async () => {
    const add = vi.fn().mockResolvedValue(undefined);
    render(<TimingReport timing={{ ...timing, sessions: [], sessionCount: 0 }} add={add} />);
    fireEvent.click(screen.getByRole('button', { name: 'Ajouter une séance' }));
    const form = screen.getByRole('form', { name: 'Ajouter une séance' });
    fireEvent.change(within(form).getByLabelText('Date et heure de début'), {
      target: { value: '2026-11-28T14:30' },
    });
    fill('Heures', '2');
    fill('Minutes', '15');
    fireEvent.change(within(form).getByRole('combobox', { name: 'Leçon travaillée' }), {
      target: { value: '3' },
    });
    fill('Motif', 'Séance en salle');
    expect(form.textContent).toMatch(/Fin : 28 novembre 2026 à 16:45/);
    fireEvent.click(within(form).getByRole('button', { name: 'Ajouter la séance' }));
    expect(add).toHaveBeenCalledWith({
      startedAt: new Date(2026, 10, 28, 14, 30).toISOString(),
      seconds: 8100,
      lessonId: 3,
      reason: 'Séance en salle',
    });
    await waitFor(() => expect(screen.queryByRole('form')).toBeNull());
  });

  it('envoie la correction et affiche la réponse du serveur', async () => {
    HTMLDialogElement.prototype.showModal = function () {
      this.open = true;
    };
    const corrected: StudyTiming = { ...timing, totalSeconds: 7200 };
    const fetch = vi.fn((_url: string, init: RequestInit) =>
      Promise.resolve(Response.json(init.method === 'PATCH' ? corrected : timing)),
    );
    vi.stubGlobal('fetch', fetch);
    render(
      <QueryClientProvider client={createQueryClient()}>
        <TimingButton
          path="/learners/7/timing"
          sessionsPath="/learners/7/sessions"
          title="Fanja · SQL"
        />
      </QueryClientProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: /Détail du temps/ }));
    await screen.findByRole('list', { name: 'Séances' });
    fireEvent.click(within(sessionRows()[1]!).getByRole('button', { name: /Modifier la durée/ }));
    fill('Heures', '2');
    fill('Motif', 'Visio non comptée');
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer la durée' }));
    await screen.findByText('2 h');
    const [url, init] = fetch.mock.calls.find(([, options]) => options.method === 'PATCH')!;
    expect(url).toBe('/api/learners/7/sessions/11');
    expect(JSON.parse(init.body as string)).toEqual({ seconds: 7200, reason: 'Visio non comptée' });
    vi.unstubAllGlobals();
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
