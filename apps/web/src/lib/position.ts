/** Retient où l'on en est dans la salle de cours, pour s'y retrouver la prochaine fois. */
import { useCallback, useEffect, useRef } from 'react';

/** Le défilement s'arrête avant que sa position parte. */
export const SAVE_AFTER_MS = 1000;

export function savePosition(enrollmentId: number, lessonId: number, ratio?: number) {
  // « keepalive » : la requête part même si la page se ferme. Perdue, la suivante la remplace.
  return fetch(`/api/calls/${enrollmentId}/position`, {
    method: 'PUT',
    keepalive: true,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ lessonId, ratio }),
  }).catch(() => {});
}

export function usePositionSaver(enrollmentId: number) {
  const waiting = useRef<{ lessonId: number; ratio: number } | null>(null);
  const timer = useRef<number>(undefined);
  const flush = useCallback(() => {
    window.clearTimeout(timer.current);
    const position = waiting.current;
    waiting.current = null;
    if (position) void savePosition(enrollmentId, position.lessonId, position.ratio);
  }, [enrollmentId]);
  useEffect(() => {
    window.addEventListener('pagehide', flush);
    return () => {
      window.removeEventListener('pagehide', flush);
      flush();
    };
  }, [flush]);
  return useCallback(
    (lessonId: number, ratio: number) => {
      waiting.current = { lessonId, ratio };
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(flush, SAVE_AFTER_MS);
    },
    [flush],
  );
}
