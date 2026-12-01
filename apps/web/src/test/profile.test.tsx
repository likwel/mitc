import type { PublicProfile } from '@formeo/shared';
import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { ProfileButton, ProfileProvider } from '../components/Profile';
import { createQueryClient } from '../lib/query-client';

// L'environnement de test ne connaît pas les fenêtres modales.
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
    this.dispatchEvent(new Event('close'));
  };
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const course = (slug: string, relation: 'teaches' | 'follows', percent: number | null) => ({
  slug,
  title: `Formation ${slug}`,
  level: 'BEGINNER' as const,
  category: { slug: 'data-analyst', name: 'Data Analyst' },
  lessonCount: 3,
  durationMinutes: 90,
  relation,
  percent,
});
const profile: PublicProfile = {
  id: 4,
  name: 'Fanja Andrianjafy',
  headline: 'Analyste en devenir',
  role: 'STUDENT',
  avatarUrl: null,
  memberSince: '2026-11-02T08:00:00.000Z',
  courses: [course('excel', 'follows', 40), course('sql', 'follows', null)],
};

function show(response: () => Response, newTab?: boolean) {
  const fetch = vi.fn((_url: string) => Promise.resolve(response()));
  vi.stubGlobal('fetch', fetch);
  const router = createMemoryRouter([
    {
      path: '/',
      element: (
        <ProfileProvider>
          <ProfileButton userId={4} name="Fanja Andrianjafy" newTab={newTab}>
            Fanja
          </ProfileButton>
        </ProfileProvider>
      ),
    },
  ]);
  render(
    <QueryClientProvider client={createQueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Voir le profil de Fanja Andrianjafy' }));
  return fetch;
}

describe('profil visité', () => {
  it('montre la personne et ses formations dans une fenêtre', async () => {
    const fetch = show(() => Response.json(profile));
    await screen.findByRole('heading', { name: 'Fanja Andrianjafy' });
    expect(fetch.mock.calls[0]![0]).toBe('/api/users/4/profile');
    const dialog = screen.getByRole('dialog');
    expect(dialog.textContent).toMatch(/Apprenant.*Analyste en devenir.*2 novembre 2026/);
    expect(screen.getByRole('region', { name: 'Formations suivies' }).textContent).toMatch(
      /Formation excel.*Data Analyst · 3 leçons.*40 %.*Formation sql/,
    );
    expect(screen.getAllByRole('progressbar')).toHaveLength(1);
    expect(screen.getByRole('link', { name: 'Formation excel' }).getAttribute('target')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Fermer le profil' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('en salle de cours, ouvre les formations à côté de l’appel', async () => {
    show(() => Response.json(profile), true);
    const link = await screen.findByRole('link', { name: /Formation excel\s*\(nouvel onglet\)/ });
    expect(link.getAttribute('target')).toBe('_blank');
  });

  it('dit quand le profil ne peut pas être montré', async () => {
    show(() =>
      Response.json(
        { error: { code: 'not_found', message: 'Profil introuvable.' } },
        { status: 404 },
      ),
    );
    expect((await screen.findByRole('alert')).textContent).toMatch('Profil introuvable.');
  });
});
