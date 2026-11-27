import { Check, ChevronsUpDown, Search } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
} from 'react';

export interface SelectOption {
  value: string;
  label: string;
  /** Titre sous lequel l'option est rangée. */
  group?: string;
}

/** Recherche sans tenir compte des accents ni de la casse. */
export const fold = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

export function filterOptions(options: SelectOption[], query: string): SelectOption[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (!words.length) return options;
  return options.filter((option) => {
    const text = fold(`${option.group ?? ''} ${option.label}`);
    return words.every((word) => text.includes(word));
  });
}

const MAX_HEIGHT = 360;

/** Place la liste sous le champ, ou au-dessus quand la place manque. */
function place(trigger: HTMLElement): CSSProperties {
  const rect = trigger.getBoundingClientRect();
  const { clientWidth: screen } = document.documentElement;
  const width = Math.min(Math.max(rect.width, 240), screen - 16);
  const left = Math.max(8, Math.min(rect.left, screen - width - 8));
  const below = window.innerHeight - rect.bottom - 12;
  const above = rect.top - 12;
  const up = below < 260 && above > below;
  return {
    position: 'fixed',
    left,
    width,
    right: 'auto',
    top: up ? 'auto' : rect.bottom + 4,
    bottom: up ? window.innerHeight - rect.top + 4 : 'auto',
    maxHeight: Math.max(160, Math.min(MAX_HEIGHT, up ? above : below)),
  };
}

/** Liste déroulante dans laquelle on peut chercher. Remplace toutes les listes natives. */
export function SearchSelect({
  value,
  options,
  onChange,
  placeholder = 'Choisir…',
  className = '',
  disabled,
  ...field
}: {
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
  id?: string;
  'aria-label'?: string;
  'aria-invalid'?: boolean;
  'aria-describedby'?: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const [style, setStyle] = useState<CSSProperties>({});
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const id = useId();
  const listId = `${id}list`;
  const selected = options.find((option) => option.value === value);
  const found = open ? filterOptions(options, query) : [];
  const current = Math.min(active, found.length - 1);

  const show = (initial = '') => {
    if (disabled) return;
    setQuery(initial);
    setActive(
      initial
        ? 0
        : Math.max(
            0,
            options.findIndex((o) => o.value === value),
          ),
    );
    setOpen(true);
  };
  const close = useCallback((focus = true) => {
    setOpen(false);
    if (focus) trigger.current?.focus();
  }, []);
  const choose = (option: SelectOption) => {
    close();
    if (option.value !== value) onChange(option.value);
  };

  useLayoutEffect(() => {
    if (!open) return;
    const move = () => trigger.current && setStyle(place(trigger.current));
    move();
    // La couche supérieure du navigateur évite que la liste soit rognée par la page.
    panel.current?.showPopover?.();
    search.current?.focus({ preventScroll: true });
    window.addEventListener('resize', move);
    window.addEventListener('scroll', move, true);
    return () => {
      window.removeEventListener('resize', move);
      window.removeEventListener('scroll', move, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!panel.current?.contains(target) && !trigger.current?.contains(target)) close(false);
    };
    document.addEventListener('pointerdown', outside, true);
    return () => document.removeEventListener('pointerdown', outside, true);
  }, [open, close]);

  useEffect(() => {
    if (open) document.getElementById(`${id}${current}`)?.scrollIntoView?.({ block: 'nearest' });
  }, [open, current, id, style]);

  const onSearchKey = (event: KeyboardEvent) => {
    const steps: Record<string, number> = {
      ArrowDown: current + 1,
      ArrowUp: current - 1,
      PageDown: current + 8,
      PageUp: current - 8,
    };
    if (event.key in steps) {
      event.preventDefault();
      setActive(Math.max(0, Math.min(found.length - 1, steps[event.key]!)));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const option = found[current];
      if (option) choose(option);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      close();
    } else if (event.key === 'Tab') {
      close();
    }
  };

  return (
    <>
      <button
        {...field}
        ref={trigger}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        disabled={disabled}
        className={`input flex min-w-0 cursor-pointer items-center justify-between gap-2 text-left disabled:cursor-not-allowed disabled:opacity-55 ${className}`}
        onClick={() => (open ? close() : show())}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            show();
          } else if (/^[\p{L}\p{N}]$/u.test(event.key) && !event.ctrlKey && !event.metaKey) {
            event.preventDefault();
            show(event.key);
          }
        }}
      >
        <span className={`truncate ${selected ? '' : 'text-muted'}`}>
          {selected?.label ?? placeholder}
        </span>
        <ChevronsUpDown className="size-4 shrink-0 text-muted" aria-hidden />
      </button>
      {open && (
        <div
          ref={panel}
          popover={'showPopover' in HTMLElement.prototype ? 'manual' : undefined}
          style={style}
          className="z-50 m-0 flex animate-fade-in flex-col overflow-hidden rounded-xl border border-brand-200 bg-white p-0 text-base font-normal text-ink shadow-lift"
        >
          <div className="relative shrink-0 border-b border-line p-2">
            <Search
              className="pointer-events-none absolute top-1/2 left-5 size-4 -translate-y-1/2 text-muted"
              aria-hidden
            />
            <input
              ref={search}
              type="search"
              className="input !py-1.5 !pl-9"
              placeholder="Rechercher…"
              aria-label="Rechercher dans la liste"
              aria-controls={listId}
              aria-activedescendant={found[current] ? `${id}${current}` : undefined}
              autoComplete="off"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setActive(0);
              }}
              onKeyDown={onSearchKey}
            />
          </div>
          <ul id={listId} role="listbox" className="min-h-0 overflow-y-auto overscroll-contain p-1">
            {found.map((option, index) => (
              <li key={option.value} role="presentation">
                {option.group && option.group !== found[index - 1]?.group && (
                  <p className="px-3 pt-2 pb-1 text-sm font-bold text-brand-600">{option.group}</p>
                )}
                <div
                  id={`${id}${index}`}
                  role="option"
                  aria-selected={option.value === value}
                  className={`flex cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2 ${index === current ? 'bg-brand-100' : ''} ${option.value === value ? 'font-bold text-brand-700' : ''}`}
                  onPointerMove={() => setActive(index)}
                  // Le champ de recherche garde le focus.
                  onPointerDown={(event) => event.preventDefault()}
                  onClick={() => choose(option)}
                >
                  <span>{option.label}</span>
                  {option.value === value && <Check className="size-4 shrink-0" aria-hidden />}
                </div>
              </li>
            ))}
          </ul>
          {found.length === 0 && (
            <p role="status" className="px-4 py-3 text-muted">
              Aucun résultat
            </p>
          )}
        </div>
      )}
    </>
  );
}
