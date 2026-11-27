/** Chronologie d'une formation : à quelle heure commence et finit chaque chapitre. */
export interface Slot {
  start: number;
  end: number;
}

export interface ChapterSlot extends Slot {
  lessons: Slot[];
  /** Première et dernière séance couvertes, ou null si les séances ne sont pas précisées. */
  sessions: [number, number] | null;
}

export function schedule(course: {
  modules: { lessons: { durationMinutes: number }[] }[];
  sessionCount: number;
  durationMinutes: number;
}): ChapterSlot[] {
  const session = course.sessionCount ? course.durationMinutes / course.sessionCount : 0;
  let clock = 0;
  return course.modules.map((module) => {
    const start = clock;
    const lessons = module.lessons.map((lesson) => {
      const slot = { start: clock, end: clock + lesson.durationMinutes };
      clock = slot.end;
      return slot;
    });
    return {
      start,
      end: clock,
      lessons,
      sessions:
        session && clock > start
          ? [Math.floor(start / session) + 1, Math.ceil(clock / session)]
          : null,
    };
  });
}

/** Repère de temps depuis le début de la formation : « 7 h 40 ». */
export const formatMark = (minutes: number) =>
  `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')}`;

export const formatRange = ({ start, end }: Slot) => `${formatMark(start)} → ${formatMark(end)}`;

export const formatSessions = ([first, last]: [number, number]) =>
  first === last ? `Séance ${first}` : `Séances ${first} à ${last}`;

/** Durée estimée d'un chapitre : la somme de ses leçons. */
export const chapterEstimate = (module: {
  id: number;
  title: string;
  lessons: { durationMinutes: number }[];
}) => ({
  id: module.id,
  title: module.title,
  minutes: module.lessons.reduce((total, lesson) => total + lesson.durationMinutes, 0),
});
