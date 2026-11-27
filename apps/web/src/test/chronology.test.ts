import { describe, expect, it } from 'vitest';
import { formatRange, formatSessions, schedule } from '../lib/chronology';

const lessons = (...minutes: number[]) => ({
  lessons: minutes.map((durationMinutes) => ({ durationMinutes })),
});

describe('chronologie', () => {
  it('enchaîne les chapitres et les répartit sur les séances de 3 h', () => {
    const [first, second] = schedule({
      modules: [lessons(140, 320, 20), lessons(60, 160, 20)],
      sessionCount: 4,
      durationMinutes: 720,
    });
    expect(formatRange(first!)).toBe('0 h 00 → 8 h 00');
    expect(formatSessions(first!.sessions!)).toBe('Séances 1 à 3');
    expect(first!.lessons[1]).toEqual({ start: 140, end: 460 });
    // Le chapitre suivant commence dans la séance entamée.
    expect(formatRange(second!)).toBe('8 h 00 → 12 h 00');
    expect(formatSessions(second!.sessions!)).toBe('Séances 3 à 4');
  });

  it('se passe des séances quand elles ne sont pas précisées', () => {
    const [only] = schedule({ modules: [lessons(30)], sessionCount: 0, durationMinutes: 30 });
    expect(only!.sessions).toBeNull();
  });
});
