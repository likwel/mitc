import { folderSchema, type FolderDetail } from '@formeo/shared';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, LogOut, Pencil, Trash2, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useConfirm } from '../components/ConfirmDialog';
import { CourseCard } from '../components/CourseCard';
import { FolderSharing } from '../components/FolderSharing';
import { Reveal } from '../components/motion';
import { Alert, EmptyState, ErrorState, PageBanner, Spinner } from '../components/ui';
import { api } from '../lib/api';
import { useFolderAction } from '../lib/folders';
import { plural } from '../lib/format';
import { useTitle } from '../lib/hooks';

function Folder({ folder }: { folder: FolderDetail }) {
  const action = useFolderAction();
  const confirm = useConfirm();
  const navigate = useNavigate();
  const [renaming, setRenaming] = useState<string>();
  const [error, setError] = useState<string>();

  const rename = (event: FormEvent) => {
    event.preventDefault();
    const result = folderSchema.safeParse({ name: renaming });
    if (!result.success) return setError(result.error.issues[0]?.message);
    setError(undefined);
    action.mutate(
      { path: `/${folder.id}`, method: 'PATCH', body: result.data, success: 'Dossier renommé.' },
      { onSuccess: () => setRenaming(undefined) },
    );
  };
  const quit = async () => {
    const confirmed = await confirm(
      folder.owned
        ? {
            title: 'Supprimer ce dossier ?',
            message: `« ${folder.name} » disparaîtra, y compris pour les personnes invitées. Les formations ne sont pas supprimées.`,
            confirmLabel: 'Supprimer',
          }
        : {
            title: 'Quitter ce dossier ?',
            message: 'Il faudra une nouvelle invitation pour le revoir.',
            confirmLabel: 'Quitter',
          },
    );
    if (!confirmed) return;
    action.mutate(
      folder.owned
        ? { path: `/${folder.id}`, method: 'DELETE', success: 'Dossier supprimé.' }
        : { path: `/${folder.id}/leave`, method: 'POST', success: 'Vous avez quitté le dossier.' },
      { onSuccess: () => void navigate('/favoris') },
    );
  };

  return (
    <>
      <PageBanner
        title={folder.name}
        subtitle={`${folder.owned ? 'Mon dossier' : `Partagé par ${folder.ownerName}`} · ${plural(folder.courseCount, 'formation')}`}
      >
        <div className="flex flex-wrap gap-2">
          <Link to="/favoris" className="btn btn-glass">
            <ArrowLeft className="size-4" aria-hidden /> Mes favoris
          </Link>
          {folder.owned && (
            <button
              type="button"
              className="btn btn-glass"
              onClick={() => setRenaming(folder.name)}
            >
              <Pencil className="size-4" aria-hidden /> Renommer
            </button>
          )}
          <button type="button" className="btn btn-glass" onClick={() => void quit()}>
            {folder.owned ? (
              <Trash2 className="size-4" aria-hidden />
            ) : (
              <LogOut className="size-4" aria-hidden />
            )}
            {folder.owned ? 'Supprimer' : 'Quitter'}
          </button>
        </div>
      </PageBanner>

      <div
        className={`container-page grid grid-cols-1 items-start gap-8 py-8 ${folder.owned ? 'lg:grid-cols-[minmax(0,1fr)_340px]' : ''}`}
      >
        <div className="space-y-5">
          {renaming !== undefined && (
            <form onSubmit={rename} className="card flex animate-slide-down flex-wrap gap-2 p-4">
              <input
                autoFocus
                className="input min-w-0 flex-1 basis-60"
                aria-label="Nouveau nom du dossier"
                maxLength={60}
                value={renaming}
                onChange={(event) => setRenaming(event.target.value)}
              />
              <button type="submit" className="btn btn-primary" disabled={action.isPending}>
                Enregistrer
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setRenaming(undefined)}
              >
                Annuler
              </button>
            </form>
          )}
          {(error ?? action.error?.message) && <Alert>{error ?? action.error!.message}</Alert>}
          {folder.unavailableCount > 0 && (
            <p className="rounded-xl bg-amber-50 px-4 py-3 text-amber-900">
              {plural(folder.unavailableCount, 'formation')} de ce dossier n’
              {folder.unavailableCount > 1 ? 'sont' : 'est'} plus disponible
              {folder.unavailableCount > 1 ? 's' : ''} pour le moment.
            </p>
          )}
          {folder.courses.length ? (
            <ul
              aria-label="Formations du dossier"
              className={`grid gap-6 sm:grid-cols-2 ${folder.owned ? 'xl:grid-cols-3' : 'lg:grid-cols-3 xl:grid-cols-4'}`}
            >
              {folder.courses.map((course, i) => (
                <li key={course.id} className="flex flex-col gap-2">
                  <Reveal delay={(i % 4) * 80} className="flex-1">
                    <CourseCard course={course} />
                  </Reveal>
                  {folder.owned && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      aria-label={`Retirer du dossier : ${course.title}`}
                      disabled={action.isPending}
                      onClick={() =>
                        action.mutate({
                          path: `/${folder.id}/courses/${course.id}`,
                          method: 'DELETE',
                          success: 'Formation retirée du dossier.',
                        })
                      }
                    >
                      <X className="size-4" aria-hidden /> Retirer du dossier
                    </button>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title="Ce dossier est vide">
              {folder.owned && (
                <>
                  <p className="text-muted">Touchez le cœur d’une formation pour l’ajouter ici.</p>
                  <Link to="/formations" className="btn btn-primary">
                    Explorer le catalogue
                  </Link>
                </>
              )}
            </EmptyState>
          )}
        </div>
        {folder.owned && <FolderSharing folder={folder} />}
      </div>
    </>
  );
}

export function FolderPage() {
  const { folderId = '' } = useParams();
  const query = useQuery({
    queryKey: ['folder', folderId],
    queryFn: () => api<FolderDetail>(`/folders/${encodeURIComponent(folderId)}`),
  });
  useTitle(query.data?.name ?? 'Dossier');
  if (query.isPending) return <Spinner />;
  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  return <Folder key={query.data.id} folder={query.data} />;
}
