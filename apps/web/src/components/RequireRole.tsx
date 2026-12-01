import type { Role } from '@formeo/shared';
import { Navigate, Outlet, useLocation } from 'react-router';
import { useMe } from '../lib/hooks';
import { ErrorState, Spinner } from './ui';

/** Confort d'affichage seulement : les droits sont vérifiés par l'API. */
export function RequireRole({
  roles,
  message = 'Vous n’avez pas accès à cette page.',
}: {
  roles?: Role[];
  message?: string;
}) {
  const me = useMe();
  const location = useLocation();
  if (me.isPending) return <Spinner />;
  if (me.isError) return <ErrorState error={me.error} onRetry={() => void me.refetch()} />;
  if (!me.data) {
    const redirect = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/connexion?redirect=${redirect}`} replace />;
  }
  if (roles && !roles.includes(me.data.role)) {
    return <ErrorState error={new Error(message)} />;
  }
  return <Outlet />;
}
