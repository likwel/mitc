import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useStudySession } from '../lib/study';

/** Un serveur factice : il retient la pause, comme le vrai. */
let paused = false;
const calls: string[] = [];
const state = () => ({
  startedAt: paused ? null : '2026-12-01T08:00:00.000Z',
  totalSeconds: 60,
  serverNow: '2026-12-01T08:01:00.000Z',
  paused,
  moduleId: null,
  chapters: {},
});

beforeEach(() => {
  vi.useFakeTimers();
  paused = false;
  calls.length = 0;
  vi.stubGlobal('BroadcastChannel', undefined);
  vi.stubGlobal('fetch', (url: string, init: RequestInit = {}) => {
    const body = init.body ? JSON.parse(init.body as string) : {};
    const action = url.endsWith('/stop')
      ? `stop${body.paused ? ' pause' : ''}`
      : init.method === 'POST'
        ? `signal${body.resume ? ' reprise' : ''}`
        : 'lecture';
    calls.push(action);
    if (action === 'stop pause') paused = true;
    if (action === 'signal reprise') paused = false;
    return Promise.resolve(Response.json(state()));
  });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

describe('chronomètre commun au lecteur et à la salle de cours', () => {
  it('suit une pause décidée sur une autre page, sans la relancer', async () => {
    const page = renderHook(() => useStudySession('sql', true, 1));
    await wait(0);
    expect(page.result.current.paused).toBe(false);
    paused = true; // mise en pause ailleurs
    await wait(5000);
    expect(page.result.current.paused).toBe(true);
    await wait(60_000);
    expect(calls).not.toContain('signal reprise');
    expect(page.result.current.paused).toBe(true);
  });

  it('met en pause et reprend à la demande', async () => {
    const page = renderHook(() => useStudySession('sql', true, 1));
    await wait(0);
    await act(async () => page.result.current.pause());
    expect(page.result.current.paused).toBe(true);
    expect(calls).toContain('stop pause');
    await act(async () => page.result.current.resume());
    expect(calls).toContain('signal reprise');
    expect(page.result.current.paused).toBe(false);
  });

  it('quitter la salle met en pause ; quitter le lecteur arrête seulement', async () => {
    const room = renderHook(() => useStudySession('sql', true, 1, { pauseOnLeave: true }));
    await wait(0);
    room.unmount();
    await wait(0);
    expect(calls.at(-1)).toBe('stop pause');

    paused = false;
    calls.length = 0;
    const reader = renderHook(() => useStudySession('html', true, 1));
    await wait(0);
    reader.unmount();
    await wait(900);
    expect(calls.at(-1)).toBe('stop');
  });

  it('la pause d’une salle quittée n’est pas annulée par le lecteur qui s’ouvre', async () => {
    const room = renderHook(() => useStudySession('css', true, 1, { pauseOnLeave: true }));
    await wait(0);
    room.unmount();
    const reader = renderHook(() => useStudySession('css', true, 1));
    await wait(10);
    expect(calls).toContain('stop pause');
    expect(reader.result.current.paused).toBe(true);
  });

  it('n’appelle rien pour le formateur', async () => {
    const page = renderHook(() => useStudySession('sql', false, 1, { pauseOnLeave: true }));
    await wait(0);
    act(() => page.result.current.pause());
    page.unmount();
    await wait(1000);
    expect(calls).toEqual([]);
  });
});
