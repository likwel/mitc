import { MAX_NOTE_LENGTH, type CourseNote } from '@formeo/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, NotebookPen, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { api } from '../lib/api';
import { downloadFile } from '../lib/examples';
import { MarkdownEditor } from './MarkdownEditor';
import { ErrorState, Spinner } from './ui';

const SAVE_AFTER_MS = 800;
type Status = 'saved' | 'saving' | 'failed';
const labels: Record<Status, string> = {
  saved: 'Enregistré',
  saving: 'Enregistrement…',
  failed: 'Non enregistré : nouvel essai à la prochaine frappe',
};

function Notebook({ slug, initial }: { slug: string; initial: string }) {
  const client = useQueryClient();
  const [content, setContent] = useState(initial);
  const [status, setStatus] = useState<Status>('saved');
  const path = `/courses/${encodeURIComponent(slug)}/note`;
  /** Texte qui attend d'être envoyé. */
  const pending = useRef<string | null>(null);
  const timer = useRef<number>(undefined);
  /** Les envois se suivent : un ancien texte n'écrase jamais un plus récent. */
  const chain = useRef<Promise<unknown>>(Promise.resolve());

  const save = () => {
    window.clearTimeout(timer.current);
    const text = pending.current;
    if (text === null) return;
    pending.current = null;
    chain.current = chain.current.then(async () => {
      try {
        const note = await api<CourseNote>(path, { method: 'PUT', body: { content: text } });
        client.setQueryData(['note', slug], note);
        if (pending.current === null) setStatus('saved');
      } catch {
        pending.current ??= text;
        setStatus('failed');
      }
    });
  };
  const latest = useRef(save);
  latest.current = save;
  // Fermer le panneau ou la page envoie ce qui reste.
  useEffect(() => {
    const flush = () => latest.current();
    window.addEventListener('pagehide', flush);
    return () => {
      window.removeEventListener('pagehide', flush);
      flush();
    };
  }, []);

  const change = (value: string) => {
    const text = value.slice(0, MAX_NOTE_LENGTH);
    setContent(text);
    setStatus('saving');
    pending.current = text;
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => latest.current(), SAVE_AFTER_MS);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-3">
      <MarkdownEditor
        compact
        value={content}
        onChange={change}
        rows={12}
        aria-label="Mes notes"
        placeholder="Vos notes sur cette formation…"
      />
      <div className="flex items-center justify-between gap-2 text-sm">
        <p role="status" className={status === 'failed' ? 'font-bold text-red-700' : 'text-muted'}>
          {labels[status]}
        </p>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          disabled={!content.trim()}
          onClick={() => downloadFile({ name: `notes-${slug}.md`, language: 'md', code: content })}
        >
          <Download className="size-4" aria-hidden /> Télécharger
        </button>
      </div>
    </div>
  );
}

/** Carnet personnel, ouvert à côté du cours. Personne d'autre ne le lit. */
export function NotesPanel({ slug, onClose }: { slug: string; onClose: () => void }) {
  const query = useQuery({
    queryKey: ['note', slug],
    queryFn: () => api<CourseNote>(`/courses/${encodeURIComponent(slug)}/note`),
    staleTime: 0,
  });
  return (
    <section
      role="dialog"
      aria-label="Mes notes"
      onKeyDown={(event) => event.key === 'Escape' && onClose()}
      className="fixed inset-x-0 bottom-0 z-40 flex h-[75dvh] animate-slide-down flex-col rounded-t-3xl border border-line bg-white shadow-lift sm:inset-x-auto sm:bottom-4 sm:left-4 sm:h-[min(36rem,80dvh)] sm:w-[28rem] sm:rounded-3xl"
    >
      <header className="flex items-start justify-between gap-3 border-b border-line px-4 py-3">
        <div>
          <h2 className="flex items-center gap-2 font-bold">
            <NotebookPen className="size-5 text-brand-600" aria-hidden /> Mes notes
          </h2>
          <p className="text-xs text-muted">Personnelles, conservées pour cette formation.</p>
        </div>
        <button type="button" className="icon-btn" aria-label="Fermer les notes" onClick={onClose}>
          <X className="size-5" aria-hidden />
        </button>
      </header>
      {/* Le texte n'est monté qu'une fois relu : une saisie n'est jamais écrasée. */}
      {query.data && !query.isFetching ? (
        <Notebook slug={slug} initial={query.data.content} />
      ) : query.isError ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      ) : (
        <Spinner />
      )}
    </section>
  );
}
