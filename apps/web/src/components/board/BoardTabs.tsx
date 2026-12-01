/** Les pages de l'ardoise, un onglet chacune : en ouvrir, les renommer, les supprimer. */
import { MAX_BOARD_PAGES, MAX_PAGE_NAME, type BoardPage } from '@formeo/shared';
import { Pencil, Plus, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { ScrollRow } from '../ScrollRow';

function Rename({ name, onDone }: { name: string; onDone: (name?: string) => void }) {
  const [value, setValue] = useState(name);
  const done = useRef(false);
  /** Une seule fois : la validation fait aussi perdre le focus. */
  const finish = (next?: string) => {
    if (done.current) return;
    done.current = true;
    onDone(next?.trim() || undefined);
  };
  return (
    <form
      className="flex"
      onSubmit={(event) => {
        event.preventDefault();
        finish(value);
      }}
    >
      <input
        className="input !w-40 !rounded-lg !py-1 text-sm"
        aria-label="Nom de la page"
        autoFocus
        maxLength={MAX_PAGE_NAME}
        value={value}
        onFocus={(event) => event.target.select()}
        onChange={(event) => setValue(event.target.value)}
        onBlur={() => finish(value)}
        onKeyDown={(event) => {
          event.stopPropagation();
          if (event.key === 'Escape') finish();
        }}
      />
    </form>
  );
}

export function BoardTabs({
  pages,
  active,
  disabled,
  onShow,
  onAdd,
  onRename,
  onRemove,
}: {
  pages: BoardPage[];
  active: string;
  /** Vrai : on suit la page des autres. */
  disabled?: boolean;
  onShow: (pageId: string) => void;
  onAdd: () => void;
  onRename: (pageId: string, name: string) => void;
  onRemove: (page: BoardPage) => void;
}) {
  const [renaming, setRenaming] = useState<string | null>(null);
  const small =
    'flex size-7 shrink-0 items-center justify-center rounded-md text-muted hover:bg-brand-100 hover:text-brand-700';
  return (
    <div className="flex items-center gap-1 bg-surface px-2 pt-1">
      <ScrollRow fade="var(--color-surface)">
        <div role="tablist" aria-label="Pages de l’ardoise" className="flex min-w-max gap-1">
          {pages.map((page) => {
            const shown = page.id === active;
            return (
              <div
                key={page.id}
                className={`flex items-center gap-0.5 rounded-t-lg border border-b-0 pr-1 ${shown ? 'border-line bg-white' : 'border-transparent'}`}
              >
                {renaming === page.id && !disabled ? (
                  <Rename
                    name={page.name}
                    onDone={(name) => {
                      setRenaming(null);
                      if (name && name !== page.name) onRename(page.id, name);
                    }}
                  />
                ) : (
                  <button
                    type="button"
                    role="tab"
                    aria-selected={shown}
                    disabled={disabled && !shown}
                    title={disabled ? page.name : `${page.name} (double clic : renommer)`}
                    className={`max-w-40 truncate px-2.5 py-1.5 text-sm font-semibold disabled:opacity-60 ${shown ? 'text-brand-700' : 'text-muted hover:text-ink'}`}
                    onClick={() => !shown && onShow(page.id)}
                    onDoubleClick={() => !disabled && setRenaming(page.id)}
                  >
                    {page.name}
                  </button>
                )}
                {shown && !disabled && renaming !== page.id && (
                  <>
                    <button
                      type="button"
                      className={small}
                      aria-label={`Renommer ${page.name}`}
                      title="Renommer"
                      onClick={() => setRenaming(page.id)}
                    >
                      <Pencil className="size-3.5" aria-hidden />
                    </button>
                    {pages.length > 1 && (
                      <button
                        type="button"
                        className={small}
                        aria-label={`Supprimer ${page.name}`}
                        title="Supprimer"
                        onClick={() => onRemove(page)}
                      >
                        <X className="size-4" aria-hidden />
                      </button>
                    )}
                  </>
                )}
              </div>
            );
          })}
        </div>
      </ScrollRow>
      <button
        type="button"
        className={`${small} mb-0.5 !size-8 disabled:opacity-40`}
        aria-label="Nouvelle page"
        title="Nouvelle page"
        disabled={disabled || pages.length >= MAX_BOARD_PAGES}
        onClick={onAdd}
      >
        <Plus className="size-5" aria-hidden />
      </button>
    </div>
  );
}
