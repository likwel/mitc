import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useSeenAlerts } from '../lib/notifications';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const alert = (enrollmentId: number, read: boolean) => ({ id: enrollmentId, enrollmentId, read });

describe('notifications vues en ouvrant la salle', () => {
  it('marque à l’ouverture, même si la liste connue ne signale rien, puis à chaque nouveauté', async () => {
    const posts: unknown[] = [];
    vi.stubGlobal('fetch', (url: string, init: RequestInit = {}) => {
      if (url.endsWith('/read')) posts.push(JSON.parse(init.body as string));
      return Promise.resolve(Response.json({ user: { id: 1 }, items: [], unread: 0 }));
    });
    const client = new QueryClient();
    client.setQueryData(['me'], { id: 1 });
    client.setQueryData(['notifications'], { items: [alert(7, true)] });
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    renderHook(() => useSeenAlerts(7), { wrapper });
    // Le cache prévient les composants au tour suivant.
    const settle = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 20)));
    await settle();
    expect(posts).toEqual([{ enrollmentId: 7 }]);

    // Une alerte d'une autre inscription ne change rien ; une de celle-ci est marquée.
    client.setQueryData(['notifications'], { items: [alert(9, false)] });
    await settle();
    expect(posts).toHaveLength(1);
    client.setQueryData(['notifications'], { items: [alert(7, false)] });
    await settle();
    expect(posts).toHaveLength(2);
  });
});
