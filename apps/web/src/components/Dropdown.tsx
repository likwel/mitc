import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router';

/** Panneau déroulant fermé par Échap, un clic à côté ou un changement de page. */
export function Dropdown({
  button,
  label,
  align = 'left',
  className = '',
  panelClass = 'w-64',
  children,
  onToggle,
}: {
  button: (open: boolean) => ReactNode;
  label?: string;
  align?: 'left' | 'right';
  className?: string;
  panelClass?: string;
  children: ReactNode;
  onToggle?: (open: boolean) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const location = useLocation();

  useEffect(() => setOpen(false), [location.key]);
  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && setOpen(false);
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className={`relative ${className}`}>
      <button
        type="button"
        className="rounded-full"
        aria-expanded={open}
        aria-label={label}
        onClick={() => {
          setOpen(!open);
          onToggle?.(!open);
        }}
      >
        {button(open)}
      </button>
      {open && (
        <div
          className={`card absolute top-full z-40 mt-3 animate-pop p-2 shadow-lift ${panelClass} ${align === 'right' ? 'right-0 origin-top-right' : 'left-0 origin-top-left'}`}
        >
          {children}
        </div>
      )}
    </div>
  );
}
