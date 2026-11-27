import { useEffect, useRef } from 'react';
import { notificationText, useNotifications } from '../lib/notifications';
import { useToast } from './Toast';

/** Annonce les nouvelles notifications : message à l'écran, alerte du navigateur en arrière-plan. */
export function NotificationWatcher() {
  const query = useNotifications();
  const notify = useToast();
  const latest = useRef<number | undefined>(undefined);

  useEffect(() => {
    const items = query.data?.items;
    if (!items) {
      latest.current = undefined;
      return;
    }
    const newest = items[0]?.id ?? 0;
    // Au premier chargement, les anciennes alertes ne sont pas rejouées.
    if (latest.current !== undefined) {
      for (const item of items.filter((i) => i.id > latest.current! && !i.read).reverse()) {
        notify(notificationText(item), 'info');
        if (document.hidden && window.Notification?.permission === 'granted') {
          new window.Notification('Formeo', { body: notificationText(item), icon: '/logo.png' });
        }
      }
    }
    latest.current = newest;
  }, [query.data, notify]);

  return null;
}
