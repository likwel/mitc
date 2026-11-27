import { MAX_SESSION_SECONDS, type Statement, type Timesheet } from '@formeo/shared';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { api } from './api';

export function useTimesheet() {
  return useQuery({
    queryKey: ['timesheet'],
    queryFn: () => api<Timesheet>('/timesheet'),
    // Un chronomètre peut être lancé ou arrêté depuis un autre appareil.
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
  });
}

export function useStatements() {
  return useQuery({
    queryKey: ['statements'],
    queryFn: async () => (await api<{ items: Statement[] }>('/timesheet/statements')).items,
    refetchOnWindowFocus: true,
  });
}

/**
 * Secondes écoulées depuis le début de la session, calées sur l'heure du serveur :
 * une horloge de poste mal réglée ne fausse pas l'affichage.
 */
export function useElapsed(startedAt?: string, serverNow?: string, receivedAt = 0): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!startedAt) return;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [startedAt]);
  if (!startedAt || !serverNow) return 0;
  const server = Date.parse(serverNow) + Math.max(0, now - receivedAt);
  const seconds = Math.floor((server - Date.parse(startedAt)) / 1000);
  return Math.min(MAX_SESSION_SECONDS, Math.max(0, seconds));
}
