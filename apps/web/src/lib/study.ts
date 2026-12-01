import { STUDY_HEARTBEAT_SECONDS, type StudyState } from '@formeo/shared';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { api } from './api';
import type { CallState } from './call';
import { useElapsed } from './timesheet';

/** Arrêts différés : un démontage suivi d'un remontage immédiat ne coupe pas la séance. */
const pendingStops = new Map<string, number>();

/**
 * Pause demandée en quittant la salle, pas encore enregistrée. Seule la salle elle-même peut
 * l'annuler ; la page qui s'ouvre ensuite attend qu'elle soit faite avant de signaler sa présence.
 */
const pendingPauses = new Map<string, { done: Promise<void>; cancel: () => void }>();

function pauseSoon(slug: string, send: () => Promise<unknown>) {
  let finish = () => {};
  const done = new Promise<void>((resolve) => (finish = resolve));
  const settle = () => {
    if (pendingPauses.get(slug)?.done === done) pendingPauses.delete(slug);
    finish();
  };
  const timer = window.setTimeout(() => void send().finally(settle), 0);
  pendingPauses.set(slug, {
    done,
    cancel: () => {
      window.clearTimeout(timer);
      settle();
    },
  });
}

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

/** Prévient les autres onglets qu'une pause ou une reprise vient d'avoir lieu. */
const CHANNEL = 'formeo-seance';
const openChannel = () =>
  typeof BroadcastChannel === 'function' ? new BroadcastChannel(CHANNEL) : null;
function announce() {
  const channel = openChannel();
  channel?.postMessage('changement');
  channel?.close();
}

/** Relecture de l'état : une pause décidée ailleurs apparaît en quelques secondes. */
const SYNC_EVERY_MS = 5000;

/**
 * Chronomètre la séance de l'apprenant tant que le lecteur ou la salle de cours est ouvert. Le
 * serveur fait foi : la pause vaut pour toutes les pages, et le formateur voit la même heure.
 */
export function useStudySession(
  slug: string,
  enabled: boolean,
  lessonId?: number,
  {
    pauseOnLeave = false,
  }: {
    /** Salle de cours : la quitter met la formation en pause. */
    pauseOnLeave?: boolean;
  } = {},
) {
  const [state, setState] = useState<Received>();
  /** Choix pris ici, en attendant la réponse du serveur. */
  const [wanted, setWanted] = useState<boolean | null>(null);
  const paused = wanted ?? !!state?.data.paused;
  const path = `/learn/${encodeURIComponent(slug)}/session`;
  const lesson = useRef(lessonId);
  lesson.current = lessonId;
  const signal = useRef<() => void>(() => {});
  /** Numéros des demandes : une réponse partie avant une pause ne la contredit pas. */
  const sent = useRef(0);
  const floor = useRef(0);

  const request = (url: string, body?: object) => {
    const number = ++sent.current;
    return api<StudyState>(url, body ? { method: 'POST', body } : {}).then((data) => {
      if (number >= floor.current) setState({ data, receivedAt: Date.now() });
      return data;
    });
  };
  const latest = useRef(request);
  latest.current = request;

  useEffect(() => {
    if (!enabled) return;
    window.clearTimeout(pendingStops.get(slug));
    // La salle remontée aussitôt (rechargement à chaud) ne se met pas en pause.
    if (pauseOnLeave) pendingPauses.get(slug)?.cancel();
    let active = true;
    // Coupure passagère : le prochain signal réessaie.
    const ignore = () => {};
    const signalPresence = () =>
      void latest.current(path, { lessonId: lesson.current }).catch(ignore);
    const ping = () => {
      const pausing = pendingPauses.get(slug);
      if (pausing) void pausing.done.then(() => active && signalPresence());
      else signalPresence();
    };
    const sync = () =>
      void latest
        .current(path)
        .then((data) => {
          // Arrêtée par une page quittée, sans pause : celle-ci est toujours ouverte.
          if (active && !data.startedAt && !data.paused) ping();
        })
        .catch(ignore);
    // `keepalive` : la requête part même si la page se ferme.
    const stop = (pause: boolean) =>
      fetch(`/api${path}/stop`, {
        method: 'POST',
        keepalive: true,
        ...(pause && {
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ paused: true }),
        }),
      })
        .then(announce)
        .catch(ignore);
    const leave = () => void stop(pauseOnLeave);
    const onVisible = () => !document.hidden && ping();

    signal.current = ping;
    ping();
    const heartbeat = window.setInterval(ping, STUDY_HEARTBEAT_SECONDS * 1000);
    const watch = window.setInterval(sync, SYNC_EVERY_MS);
    const channel = openChannel();
    if (channel) channel.onmessage = sync;
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('pagehide', leave);
    return () => {
      active = false;
      signal.current = () => {};
      window.clearInterval(heartbeat);
      window.clearInterval(watch);
      channel?.close();
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('pagehide', leave);
      if (pauseOnLeave) pauseSoon(slug, () => stop(true));
      else pendingStops.set(slug, window.setTimeout(leave, 800));
    };
  }, [enabled, path, slug, pauseOnLeave]);

  // Changer de leçon est signalé aussitôt : le temps va au bon chapitre.
  const reported = useRef(lessonId);
  useEffect(() => {
    if (reported.current === lessonId) return;
    reported.current = lessonId;
    signal.current();
  }, [lessonId]);

  const choose = (pause: boolean) => {
    if (!enabled) return;
    setWanted(pause);
    floor.current = sent.current + 1;
    const done = pause
      ? latest.current(`${path}/stop`, { paused: true })
      : latest.current(path, { lessonId: lesson.current, resume: true });
    void done
      .then(announce)
      .catch(() => {})
      .finally(() => setWanted(null));
  };

  return {
    ...useClock(state, paused),
    pause: () => choose(true),
    resume: () => choose(false),
  };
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
