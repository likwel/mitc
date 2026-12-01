import type { NotificationItem } from '@formeo/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Bell, BellRing, CheckCheck, Video } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { api } from '../lib/api';
import { formatClock, formatDate, formatTime } from '../lib/format';
import { callPath, notificationText, useNotifications } from '../lib/notifications';
import { useElapsed } from '../lib/timesheet';
import { Dropdown } from './Dropdown';

function Item({
  item,
  serverNow,
  receivedAt,
}: {
  item: NotificationItem;
  serverNow: string;
  receivedAt: number;
}) {
  const started = item.type === 'SESSION_STARTED' ? item.sessionStartedAt : null;
  const seconds = useElapsed(started ?? undefined, serverNow, receivedAt);
  return (
    <li className={`rounded-xl p-3 ${item.read ? '' : 'bg-brand-50'}`}>
      <p className="font-semibold">{notificationText(item)}</p>
      <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-sm text-muted">
        {formatDate(item.createdAt)} à {formatTime(item.createdAt)}
        {item.read && (
          <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
            <CheckCheck className="size-4" aria-hidden /> Vu
          </span>
        )}
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {item.type === 'SESSION_STARTED' &&
          (started ? (
            <span className="chip !bg-emerald-100 !text-emerald-800">
              <span aria-hidden className="size-2 animate-pulse rounded-full bg-emerald-600" />
              En séance
              <span className="font-mono tabular-nums">{formatClock(seconds)}</span>
            </span>
          ) : (
            <span className="chip">Séance terminée</span>
          ))}
        <Link to={callPath(item)} className="btn btn-secondary btn-sm">
          <Video className="size-4" aria-hidden /> Visio
        </Link>
      </div>
    </li>
  );
}

export function NotificationBell() {
  const query = useNotifications();
  const client = useQueryClient();
  const [permission, setPermission] = useState(() => window.Notification?.permission);
  const markRead = useMutation({
    mutationFn: (upToId: number) =>
      api('/notifications/read', { method: 'POST', body: { upToId } }),
    onSettled: () => client.invalidateQueries({ queryKey: ['notifications'] }),
  });
  const data = query.data;
  const unread = data?.unread ?? 0;

  return (
    <Dropdown
      align="right"
      label={unread ? `Notifications : ${unread} non lues` : 'Notifications'}
      panelClass="w-96 max-sm:fixed max-sm:inset-x-3 max-sm:top-16 max-sm:w-auto"
      // À la fermeture, ce qui a été affiché devient « lu ».
      onToggle={(open) => {
        const newest = data?.items[0]?.id;
        if (!open && newest && unread) markRead.mutate(newest);
      }}
      button={() => (
        <span className="icon-btn relative">
          <Bell className="size-5" aria-hidden />
          {unread > 0 && (
            <span
              aria-hidden
              className="absolute -top-0.5 -right-0.5 flex min-w-5 items-center justify-center rounded-full bg-red-600 px-1 text-xs font-bold text-white"
            >
              {unread > 9 ? '9+' : unread}
            </span>
          )}
        </span>
      )}
    >
      <div className="flex items-center justify-between gap-3 px-3 py-1">
        <p className="font-bold">Notifications</p>
        {unread > 0 && (
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => markRead.mutate(data!.items[0]!.id)}
          >
            Tout marquer comme lu
          </button>
        )}
      </div>
      {data?.items.length ? (
        <ul className="max-h-[60vh] space-y-1 overflow-y-auto">
          {data.items.map((item) => (
            <Item
              key={item.id}
              item={item}
              serverNow={data.serverNow}
              receivedAt={query.dataUpdatedAt}
            />
          ))}
        </ul>
      ) : (
        <p className="px-3 py-6 text-center text-muted">Aucune notification.</p>
      )}
      {permission === 'default' && (
        <button
          type="button"
          className="btn btn-ghost btn-sm mt-1 w-full"
          onClick={() => void window.Notification.requestPermission().then(setPermission)}
        >
          <BellRing className="size-4" aria-hidden /> Activer les alertes du navigateur
        </button>
      )}
    </Dropdown>
  );
}
