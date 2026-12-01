import type { NotificationItem, NotificationList } from '@formeo/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { api } from './api';
import { useMe } from './hooks';

const POLL_MS = 8_000;

export function useNotifications() {
  const me = useMe();
  return useQuery({
    queryKey: ['notifications'],
    queryFn: () => api<NotificationList>('/notifications'),
    enabled: !!me.data,
    refetchInterval: POLL_MS,
    // Le formateur doit être prévenu même quand l'onglet est en arrière-plan.
    refetchIntervalInBackground: true,
    refetchOnWindowFocus: true,
  });
}

export const notificationText = (item: NotificationItem) =>
  item.type === 'SESSION_STARTED'
    ? `${item.actorName} a commencé sa formation « ${item.courseTitle} ».`
    : `${item.actorName} vous attend en visioconférence.`;

/** Dans la salle d'une inscription, ses notifications sont vues, d'où qu'on soit venu. */
export function useSeenAlerts(enrollmentId: number) {
  const client = useQueryClient();
  const unseen = useNotifications().data?.items.some(
    (item) => item.enrollmentId === enrollmentId && !item.read,
  );
  /** À l'ouverture, on marque sans se fier à une liste peut-être ancienne. */
  const marked = useRef<number>(undefined);
  useEffect(() => {
    if (marked.current === enrollmentId && !unseen) return;
    marked.current = enrollmentId;
    void api('/notifications/read', { method: 'POST', body: { enrollmentId } })
      .then(() => client.invalidateQueries({ queryKey: ['notifications'] }))
      .catch(() => {});
  }, [unseen, enrollmentId, client]);
}

/** La salle de cours est la même pour les deux participants. */
export const callPath = (item: NotificationItem) => `/visio/${item.enrollmentId}`;
