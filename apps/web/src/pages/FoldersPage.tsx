import type { FolderSummary } from '@formeo/shared';
import { FolderPlus, Share2, Users } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { FolderCovers } from '../components/FolderCovers';
import { Reveal } from '../components/motion';
import { Alert, EmptyState, ErrorState, PageBanner, Spinner } from '../components/ui';
import { useFolderAction, useFolders } from '../lib/folders';
import { plural } from '../lib/format';
import { useTitle } from '../lib/hooks';

function FolderCard({ folder }: { folder: FolderSummary }) {
  return (
    <article className="card card-hover group relative flex h-full flex-col overflow-hidden">
      <FolderCovers covers={folder.covers} />
      <div className="flex flex-1 flex-col gap-1 p-4">
        <h3 className="text-lg leading-snug font-bold break-words group-hover:text-brand-600">
          <Link to={`/favoris/${folder.id}`} className="after:absolute after:inset-0">
            {folder.name}
          </Link>
        </h3>
        <p className="text-sm text-muted">{plural(folder.courseCount, 'formation')}</p>
        <p className="mt-auto flex items-center gap-2 pt-2 text-sm font-semibold text-brand-700">
          {!folder.owned ? (
            <>
              <Share2 className="size-4" aria-hidden /> Partagé par {folder.ownerName}
            </>
          ) : folder.memberCount ? (
            <>
              <Users className="size-4" aria-hidden /> Partagé avec{' '}
              {plural(folder.memberCount, 'personne')}
            </>
          ) : (
            <span className="font-normal text-muted">Privé</span>
          )}
        </p>
      </div>
    </article>
  );
}

function FolderGrid({ title, folders }: { title: string; folders: FolderSummary[] }) {
  return (
    <section aria-label={title}>
      <h2 className="mb-4 text-2xl font-bold">{title}</h2>
      <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {folders.map((folder, i) => (
          <li key={folder.id}>
            <Reveal delay={(i % 4) * 80} className="h-full">
              <FolderCard folder={folder} />
            </Reveal>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function FoldersPage() {
  useTitle('Mes favoris');
  const query = useFolders();
  const action = useFolderAction();
  const navigate = useNavigate();
  const [name, setName] = useState('');

  const create = (event: FormEvent) => {
    event.preventDefault();
    action.mutate(
      { path: '', method: 'POST', body: { name }, success: 'Dossier créé.' },
      { onSuccess: (folder) => void navigate(`/favoris/${folder!.id}`) },
    );
  };

  return (
    <>
      <PageBanner
        title="Mes favoris"
        subtitle="Rangez des formations dans des dossiers, et partagez-les par invitation."
      />
      <div className="container-page space-y-10 py-8">
        <form onSubmit={create} className="card flex flex-col gap-3 p-4 sm:flex-row">
          <input
            className="input flex-1"
            aria-label="Nom du dossier"
            placeholder="Nom du nouveau dossier, par exemple « Parcours de l’équipe »"
            maxLength={60}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
          <button
            type="submit"
            className="btn btn-primary"
            disabled={!name.trim() || action.isPending}
          >
            <FolderPlus className="size-5" aria-hidden /> Créer le dossier
          </button>
        </form>
        {action.isError && <Alert>{action.error.message}</Alert>}

        {query.isPending ? (
          <Spinner />
        ) : query.isError ? (
          <ErrorState error={query.error} onRetry={() => void query.refetch()} />
        ) : (
          <>
            {query.data.owned.length ? (
              <FolderGrid title="Mes dossiers" folders={query.data.owned} />
            ) : (
              <EmptyState title="Aucun dossier pour l’instant">
                <p className="text-muted">
                  Créez-en un, ou touchez le cœur d’une formation dans le catalogue.
                </p>
                <Link to="/formations" className="btn btn-secondary">
                  Explorer le catalogue
                </Link>
              </EmptyState>
            )}
            {query.data.shared.length > 0 && (
              <FolderGrid title="Partagés avec moi" folders={query.data.shared} />
            )}
          </>
        )}
      </div>
    </>
  );
}
