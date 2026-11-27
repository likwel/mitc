import { Search, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

const DELAY_MS = 300;

/** Champ de recherche qui transmet le texte après une courte pause de frappe. */
export function SearchField({
  value,
  onChange,
  label,
  placeholder,
  className = '',
}: {
  value: string;
  onChange: (value: string) => void;
  label: string;
  placeholder: string;
  className?: string;
}) {
  const [text, setText] = useState(value);
  const input = useRef<HTMLInputElement>(null);
  const change = useRef(onChange);
  change.current = onChange;

  // La valeur vient aussi d'ailleurs (adresse, bouton « Tout effacer »).
  useEffect(() => setText((now) => (now.trim() === value ? now : value)), [value]);

  useEffect(() => {
    if (text.trim() === value) return;
    const timer = window.setTimeout(() => change.current(text.trim()), DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [text, value]);

  return (
    <div className={`relative ${className}`}>
      <Search
        className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-brand-500"
        aria-hidden
      />
      <input
        ref={input}
        type="search"
        className="input !pr-11 !pl-11 [&::-webkit-search-cancel-button]:hidden"
        aria-label={label}
        placeholder={placeholder}
        maxLength={100}
        value={text}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            change.current(text.trim());
          }
        }}
      />
      {text && (
        <button
          type="button"
          className="icon-btn absolute top-1/2 right-1.5 !size-8 -translate-y-1/2"
          aria-label="Effacer la recherche"
          onClick={() => {
            setText('');
            change.current('');
            input.current?.focus();
          }}
        >
          <X className="size-4" aria-hidden />
        </button>
      )}
    </div>
  );
}
