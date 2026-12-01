import type { InvitationPreview } from '@formeo/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FolderHeart } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { Alert, ErrorState, Spinner } from '../components/ui';
import { api } from '../lib/api';
import { useMe, useSession, useTitle } from '../lib/hooks';

export function InvitationPage() {
  useTitle('Invitation');
  const { token = '' } = useParams();
  const path = `/invitations/${encodeURIComponent(token)}`;
  const me = useMe();
  const { logout } = useSession();
  const client = useQueryClient();
  const navigate = useNavigate();
  const query = useQuery({
    queryKey: ['invitation', token, me.data?.id ?? 0],
    queryFn: () => api<InvitationPreview>(path),
    enabled: !me.isPending,
  });
  const accept = useMutation({
    mutationFn: () => api<{ folderId: number }>(`${path}/accept`, { method: 'POST' }),
    onSuccess: async ({ folderId }) => {
      await client.invalidateQueries({ queryKey: ['folders'] });
      await navigate(`/favoris/${folderId}`, { replace: true });
    },
  });
  // Au retour de l'inscription ou de la connexion, le dossier s'ouvre sans autre clic.
  const [params] = useSearchParams();
  const resume =
    params.get('suite') === '1' &&
    query.data?.status === 'PENDING' &&
    me.data?.email.toLowerCase() === query.data.email;
  const started = useRef(false);
  useEffect(() => {
    if (!resume || started.current) return;
    started.current = true;
    accept.mutate();
  }, [resume]);

  if (query.isPending) return <Spinner />;
  if (query.isError) return <ErrorState error={query.error} />;
  const invitation = query.data;
  const mine = me.data?.email.toLowerCase() === invitation.email;
  const credentials = new URLSearchParams({
    redirect: `${path}?suite=1`,
    email: invitation.email,
  });

  return (
    <div className="container-page flex justify-center py-12">
      <div className="card w-full max-w-lg animate-fade-up space-y-5 p-8 text-center shadow-lift">
        <span className="mx-auto flex size-20 items-center justify-center rounded-full bg-brand-100 text-brand-700">
          <FolderHeart className="size-10" aria-hidden />
        </span>
        <div>
          <h1 className="text-2xl font-extrabold break-words">« {invitation.folderName} »</h1>
          <p className="mt-2 [overflow-wrap:anywhere] text-muted">
            <strong>{invitation.ownerName}</strong> partage ce dossier de formations avec{' '}
            <strong className="break-words">{invitation.email}</strong>.
          </p>
        </div>
        {invitation.folderId ? (
          <Link to={`/favoris/${invitation.folderId}`} className="btn btn-primary btn-lg w-full">
            Ouvrir le dossier
          </Link>
        ) : invitation.status === 'ACCEPTED' ? (
          <>
            <Alert>Cette invitation a déjà été utilisée.</Alert>
            {!me.data && (
              <Link to={`/connexion?${credentials}`} className="btn btn-primary w-full">
                Se connecter
              </Link>
            )}
          </>
        ) : invitation.status === 'EXPIRED' ? (
          <Alert>
            Cette invitation a expiré. Demandez à {invitation.ownerName} un nouveau lien.
          </Alert>
        ) : !me.data ? (
          <div className="grid gap-3">
            <p>
              Pour ouvrir le dossier et suivre ses formations, il faut un compte à cette adresse.
            </p>
            <Link to={`/inscription?${credentials}`} className="btn btn-primary btn-lg">
              Pas encore inscrit : créer mon compte
            </Link>
            <Link to={`/connexion?${credentials}`} className="btn btn-secondary">
              J’ai déjà un compte : me connecter
            </Link>
          </div>
        ) : mine ? (
          <button
            type="button"
            className="btn btn-primary btn-lg w-full"
            disabled={accept.isPending}
            onClick={() => accept.mutate()}
          >
            Accepter et ouvrir le dossier
          </button>
        ) : (
          <div className="space-y-3">
            <Alert>
              Vous êtes connecté avec {me.data.email}. Cette invitation est destinée à une autre
              adresse.
            </Alert>
            <button
              type="button"
              className="btn btn-secondary w-full"
              onClick={() => logout.mutate()}
            >
              Changer de compte
            </button>
          </div>
        )}
        {accept.isError && <Alert>{accept.error.message}</Alert>}
      </div>
    </div>
  );
}
