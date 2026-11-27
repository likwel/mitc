import { STUDY_HEARTBEAT_SECONDS, type StudyState } from '@formeo/shared';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { api } from './api';
import type { CallState } from './call';
import { useElapsed } from './timesheet';

/** Arrêts différés : un démontage suivi d'un remontage immédiat ne coupe pas la séance. */
const pendingStops = new Map<string, number>();

/** État du serveur et heure de sa réception sur ce poste. */
export interface Received {
  data: StudyState;
  receivedAt: number;
}

/**
 * Ce que le chronomètre affiche. L'apprenant et son formateur le calculent à partir du même
 * état du serveur : ils voient les mêmes chiffres.
 */
function useClock(state: Received | undefined, paused: boolean) {
  const startedAt = paused ? undefined : (state?.data.startedAt ?? undefined);
  const seconds = useElapsed(startedAt, state?.data.serverNow, state?.receivedAt);
  // Temps écoulé depuis la réception de l'état.
  const since =
    state && startedAt
      ? Math.max(
          0,
          seconds - Math.floor((Date.parse(state.data.serverNow) - Date.parse(startedAt)) / 1000),
        )
      : 0;
  const moduleId = state?.data.moduleId ?? null;
  return {
    running: !!startedAt,
    paused,
    seconds,
    totalSeconds: state ? state.data.totalSeconds + since : 0,
    /** Chapitre en cours d'étude. */
    moduleId,
    /** Temps passé sur un chapitre, séance en cours comprise. */
    chapterSeconds: (id: number) =>
      (state?.data.chapters[String(id)] ?? 0) + (id === moduleId ? since : 0),
  };
}

export type StudyClockView = ReturnType<typeof useClock>;

/**
 * Chronomètre la séance de l'apprenant tant que le lecteur est ouvert. Le serveur fait foi :
 * le formateur voit exactement la même heure de début.
 */
export function useStudySession(slug: string, enabled: boolean, lessonId?: number) {
  const [paused, setPaused] = useState(false);
  const [state, setState] = useState<Received>();
  const path = `/learn/${encodeURIComponent(slug)}/session`;
  const receive = (data: StudyState) => setState({ data, receivedAt: Date.now() });
  const lesson = useRef(lessonId);
  lesson.current = lessonId;
  const signal = useRef<() => void>(() => {});

  useEffect(() => {
    if (!enabled || paused) return;
    window.clearTimeout(pendingStops.get(slug));
    let active = true;
    const ping = () =>
      void api<StudyState>(path, { method: 'POST', body: { lessonId: lesson.current } })
        .then((data) => active && receive(data))
        // Coupure passagère : le prochain signal réessaie.
        .catch(() => {});
    // `keepalive` : la requête part même si la page se ferme.
    const stop = () =>
      void fetch(`/api${path}/stop`, { method: 'POST', keepalive: true }).catch(() => {});
    const onVisible = () => !document.hidden && ping();

    signal.current = ping;
    ping();
    const interval = window.setInterval(ping, STUDY_HEARTBEAT_SECONDS * 1000);
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('pagehide', stop);
    return () => {
      active = false;
      signal.current = () => {};
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('pagehide', stop);
      pendingStops.set(slug, window.setTimeout(stop, 800));
    };
  }, [enabled, paused, path, slug]);

  // Changer de leçon est signalé aussitôt : le temps va au bon chapitre.
  const reported = useRef(lessonId);
  useEffect(() => {
    if (reported.current === lessonId) return;
    reported.current = lessonId;
    signal.current();
  }, [lessonId]);

  const pause = () => {
    setPaused(true);
    void api<StudyState>(`${path}/stop`, { method: 'POST', body: { paused: true } })
      .then(receive)
      .catch(() => {});
  };

  return { ...useClock(state, paused), pause, resume: () => setPaused(false) };
}

/** En salle de cours, le formateur affiche le chronomètre de l'apprenant. */
export function useLearnerClock(
  enrollmentId: number,
  enabled: boolean,
  live: CallState['study'],
): StudyClockView {
  const query = useQuery({
    queryKey: ['classroom-study', enrollmentId],
    queryFn: () => api<StudyState>(`/calls/${enrollmentId}/study`),
    refetchInterval: 5000,
    enabled,
  });
  const polled = query.data ? { data: query.data, receivedAt: query.dataUpdatedAt } : undefined;
  // Pendant l'appel, l'état arrive aussi en direct : le plus récent l'emporte.
  const newest = live && (!polled || live.data.serverNow >= polled.data.serverNow) ? live : polled;
  return useClock(newest, !!newest?.data.paused);
}
