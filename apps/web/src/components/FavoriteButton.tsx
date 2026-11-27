import type { FolderDetail } from '@formeo/shared';
import { useQueryClient } from '@tanstack/react-query';
import { Heart, Plus, X } from 'lucide-react';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { Link, useLocation, useNavigate } from 'react-router';
import { api } from '../lib/api';
import { useFolderAction, useFolders } from '../lib/folders';
import { useMe } from '../lib/hooks';
import { Alert, Spinner } from './ui';

interface Course {
  id: number;
  title: string;
}

/** Fenêtre de rangement d'une formation dans ses dossiers de favoris. */
function FolderPicker({ course, onClose }: { course: Course; onClose: () => void }) {
  const folders = useFolders();
  const action = useFolderAction();
  const client = useQueryClient();
  const dialog = useRef<HTMLDialogElement>(null);
  const [name, setName] = useState<string>();
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string>();
  const title = useId();
  const owned = folders.data?.owned ?? [];
  // La case répond au clic sans attendre le serveur.
  const [pending, setPending] = useState<{ id: number; inside: boolean }>();
  const toggle = (id: number, inside: boolean) => {
    setPending({ id, inside });
    action.mutate(
      { path: `/${id}/courses/${course.id}`, method: inside ? 'PUT' : 'DELETE' },
      { onSettled: () => setPending(undefined) },
    );
  };
  // Premier dossier : un nom est proposé.
  const draft = name ?? (folders.data && !owned.length ? 'Mes favoris' : '');

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);

  const create = async (event: FormEvent) => {
    event.preventDefault();
    if (!draft.trim()) return;
    setCreating(true);
    setError(undefined);
    try {
      const folder = await api<FolderDetail>('/folders', {
        method: 'POST',
        body: { name: draft },
      });
      await api(`/folders/${folder.id}/courses/${course.id}`, { method: 'PUT' });
      setName('');
      await client.invalidateQueries({ queryKey: ['folders'] });
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setCreating(false);
    }
  };

  return createPortal(
    <dialog
      ref={dialog}
      aria-labelledby={title}
      onClose={onClose}
      className="m-auto w-[min(26rem,calc(100%-2rem))] rounded-3xl p-0 text-ink shadow-lift backdrop:bg-brand-950/60 backdrop:backdrop-blur-sm open:animate-pop"
    >
      <div className="space-y-4 p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id={title} className="text-xl font-bold">
              Ajouter à mes favoris
            </h2>
            <p className="text-sm text-muted">{course.title}</p>
          </div>
          <button
            type="button"
            className="icon-btn"
            aria-label="Fermer"
            onClick={() => dialog.current?.close()}
          >
            <X aria-hidden />
          </button>
        </div>
        {folders.isPending ? (
          <Spinner />
        ) : (
          owned.length > 0 && (
            <ul className="max-h-64 space-y-2 overflow-y-auto">
              {owned.map((folder) => {
                const inside = folder.courseIds.includes(course.id);
                const checked = pending?.id === folder.id ? pending.inside : inside;
                return (
                  <li key={folder.id}>
                    <label className="flex cursor-pointer items-center gap-3 rounded-xl border-2 border-line p-3 transition-colors has-checked:border-brand-500 has-checked:bg-brand-50">
                      <input
                        type="checkbox"
                        className="size-5 shrink-0 accent-brand-600"
                        checked={checked}
                        disabled={action.isPending}
                        onChange={() => toggle(folder.id, !inside)}
                      />
                      <span className="min-w-0 flex-1 truncate font-semibold">{folder.name}</span>
                      <span className="text-sm text-muted">{folder.courseIds.length}</span>
                    </label>
                  </li>
                );
              })}
            </ul>
          )
        )}
        <form onSubmit={create} className="flex gap-2">
          <input
            className="input min-w-0 flex-1"
            aria-label="Nom du nouveau dossier"
            placeholder="Nouveau dossier"
            maxLength={60}
            value={draft}
            onChange={(event) => setName(event.target.value)}
          />
          <button type="submit" className="btn btn-secondary" disabled={creating || !draft.trim()}>
            <Plus className="size-4" aria-hidden /> Créer
          </button>
        </form>
        {(error ?? action.error?.message) && <Alert>{error ?? action.error!.message}</Alert>}
        <div className="flex justify-between gap-3">
          <Link to="/favoris" className="btn btn-ghost" onClick={onClose}>
            Voir mes favoris
          </Link>
          <button type="button" className="btn btn-primary" onClick={() => dialog.current?.close()}>
            Terminé
          </button>
        </div>
      </div>
    </dialog>,
    document.body,
  );
}

/** Cœur d'une formation : plein quand elle est rangée dans au moins un dossier. */
export function FavoriteButton({
  course,
  withLabel = false,
  className = '',
}: {
  course: Course;
  withLabel?: boolean;
  className?: string;
}) {
  const me = useMe();
  const folders = useFolders();
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const saved = !!folders.data?.owned.some((folder) => folder.courseIds.includes(course.id));
  const label = saved ? 'Dans mes favoris' : 'Ajouter à mes favoris';

  const click = () => {
    if (me.data) return setOpen(true);
    const back = encodeURIComponent(location.pathname + location.search);
    void navigate(`/connexion?redirect=${back}`);
  };

  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-label={withLabel ? undefined : `${label} : ${course.title}`}
        title={label}
        onClick={click}
        className={
          withLabel
            ? `btn btn-secondary ${className}`
            : `flex size-9 items-center justify-center rounded-full bg-white/95 shadow transition-transform hover:scale-110 ${className}`
        }
      >
        <Heart
          className={`size-5 ${saved ? 'fill-rose-600 text-rose-600' : 'text-brand-700'}`}
          aria-hidden
        />
        {withLabel && label}
      </button>
      {open && <FolderPicker course={course} onClose={() => setOpen(false)} />}
    </>
  );
}
