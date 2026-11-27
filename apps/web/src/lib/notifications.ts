import type { NotificationItem, NotificationList } from '@formeo/shared';
import { useQuery } from '@tanstack/react-query';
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

/** La salle de cours est la même pour les deux participants. */
export const callPath = (item: NotificationItem) => `/visio/${item.enrollmentId}`;
