import { CircleAlert, CircleCheck, Star, TriangleAlert } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { formatRating } from '../lib/format';
import { LogoMark } from './Logo';
import { ScrollRow } from './ScrollRow';

export function Spinner({ label = 'Chargement…' }: { label?: string }) {
  return (
    <div role="status" className="flex flex-col items-center justify-center gap-3 py-20">
      <LogoMark className="size-20" animated live />
      <span className="font-semibold text-muted">{label}</span>
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: Error; onRetry?: () => void }) {
  return (
    <div
      role="alert"
      className="container-page flex animate-fade-up flex-col items-center gap-4 py-20 text-center"
    >
      <span className="flex size-16 items-center justify-center rounded-full bg-amber-100">
        <TriangleAlert className="size-8 text-amber-600" aria-hidden />
      </span>
      <p className="text-lg">{error.message}</p>
      {onRetry && (
        <button type="button" className="btn btn-primary" onClick={onRetry}>
          Réessayer
        </button>
      )}
    </div>
  );
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="card flex animate-fade-up flex-col items-center gap-3 border-dashed px-6 py-14 text-center">
      <LogoMark className="size-24 animate-float opacity-80" />
      <p className="text-xl font-bold">{title}</p>
      {children}
    </div>
  );
}

export function Alert({
  tone = 'error',
  children,
}: {
  tone?: 'error' | 'success';
  children: ReactNode;
}) {
  const [colors, Icon] =
    tone === 'error'
      ? (['border-red-200 bg-red-50 text-red-800', CircleAlert] as const)
      : (['border-green-200 bg-green-50 text-green-800', CircleCheck] as const);
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={`flex animate-slide-down items-start gap-2.5 rounded-xl border px-4 py-3 ${colors}`}
    >
      <Icon className="mt-0.5 size-5 shrink-0" aria-hidden />
      <p>{children}</p>
    </div>
  );
}

export function Field({
  label,
  error,
  hint,
  children,
}: {
  label: string;
  error?: string;
  hint?: string;
  children: (props: {
    id: string;
    'aria-invalid': boolean;
    'aria-describedby'?: string;
  }) => ReactNode;
}) {
  const id = useId();
  const message = error ?? hint;
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block font-semibold">
        {label}
      </label>
      {children({
        id,
        'aria-invalid': !!error,
        'aria-describedby': message ? `${id}-message` : undefined,
      })}
      {message && (
        <p
          id={`${id}-message`}
          className={`text-sm ${error ? 'animate-slide-down font-semibold text-red-700' : 'text-muted'}`}
        >
          {message}
        </p>
      )}
    </div>
  );
}

export function Avatar({
  name,
  src,
  className = 'size-10',
}: {
  name: string;
  /** Photo de profil ; les initiales la remplacent si elle manque ou ne se charge pas. */
  src?: string | null;
  className?: string;
}) {
  const [broken, setBroken] = useState<string>();
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0))
    .join('')
    .toUpperCase();
  if (src && src !== broken) {
    return (
      <img
        src={src}
        alt=""
        className={`inline-block shrink-0 rounded-full bg-brand-100 object-cover ${className}`}
        onError={() => setBroken(src)}
      />
    );
  }
  return (
    <span
      aria-hidden
      className={`inline-flex shrink-0 items-center justify-center rounded-full bg-brand-600 font-bold text-white ${className}`}
    >
      {initials}
    </span>
  );
}

export function Rating({ value, count }: { value: number; count: number }) {
  if (!count) return <span className="text-sm text-muted">Pas encore d’avis</span>;
  return (
    <span className="inline-flex items-center gap-1 text-sm">
      <Star className="size-4 fill-amber-400 text-amber-400" aria-hidden />
      <strong>
        <span className="sr-only">Note : </span>
        {formatRating(value)}
      </strong>
      <span className="text-muted">({count.toLocaleString('fr-FR')} avis)</span>
    </span>
  );
}

export function Stars({ value }: { value: number }) {
  return (
    <span className="inline-flex gap-0.5" role="img" aria-label={`${value} sur 5`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          aria-hidden
          className={`size-4 ${n <= value ? 'fill-amber-400 text-amber-400' : 'text-slate-300'}`}
        />
      ))}
    </span>
  );
}

export function ProgressBar({ percent, label }: { percent: number; label: string }) {
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuenow={percent}
      aria-valuemin={0}
      aria-valuemax={100}
      className="h-2.5 overflow-hidden rounded-full bg-brand-100"
    >
      <div
        className={`h-full rounded-full transition-[width] duration-700 ease-out-soft ${percent === 100 ? 'bg-emerald-500' : 'bg-brand-gradient'}`}
        style={{ width: `${percent}%` }}
      />
    </div>
  );
}

/** Anneau de progression ou de score, avec le pourcentage au centre. */
export function ProgressRing({
  percent,
  label,
  className = 'size-16 text-sm',
  tone = 'brand',
}: {
  percent: number;
  label: string;
  className?: string;
  tone?: 'brand' | 'success' | 'danger';
}) {
  const id = useId();
  const done = tone === 'success' || (tone === 'brand' && percent === 100);
  const stroke = tone === 'danger' ? '#dc2626' : done ? '#10b981' : `url(#${id})`;
  return (
    <span
      role="progressbar"
      aria-label={label}
      aria-valuenow={percent}
      aria-valuemin={0}
      aria-valuemax={100}
      className={`relative inline-flex shrink-0 items-center justify-center font-extrabold ${className}`}
    >
      <svg viewBox="0 0 40 40" className="absolute inset-0 size-full -rotate-90" aria-hidden>
        <defs>
          <linearGradient id={id}>
            <stop offset="0" stopColor="#653a93" />
            <stop offset="1" stopColor="#3556a3" />
          </linearGradient>
        </defs>
        <circle cx="20" cy="20" r="17" fill="none" stroke="#eae8f8" strokeWidth="4" />
        <circle
          cx="20"
          cy="20"
          r="17"
          fill="none"
          stroke={stroke}
          strokeWidth="4"
          strokeLinecap="round"
          pathLength={100}
          strokeDasharray="100 100"
          strokeDashoffset={100 - percent}
          className="transition-[stroke-dashoffset] duration-1000 ease-out-soft starting:[stroke-dashoffset:100]"
          opacity={percent ? 1 : 0}
        />
      </svg>
      {percent} %
    </span>
  );
}

/** Onglets en pastille avec un curseur qui glisse. */
export function SegmentedTabs<T extends string>({
  label,
  value,
  options,
  onChange,
  className = '',
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
  className?: string;
}) {
  const index = Math.max(
    0,
    options.findIndex((option) => option.value === value),
  );
  return (
    <ScrollRow className={className} rowClassName="rounded-full">
      <div
        role="group"
        aria-label={label}
        className="relative grid min-w-max auto-cols-fr grid-flow-col rounded-full bg-brand-100/70 p-1"
      >
        <span
          aria-hidden
          className="absolute inset-y-1 left-1 rounded-full bg-white shadow-card transition-transform duration-400 ease-out-soft"
          style={{
            width: `calc((100% - 0.5rem) / ${options.length})`,
            transform: `translateX(${index * 100}%)`,
          }}
        />
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            aria-pressed={option.value === value}
            onClick={() => onChange(option.value)}
            className={`relative rounded-full px-3 py-2 text-sm font-bold whitespace-nowrap transition-colors sm:px-5 sm:text-base ${option.value === value ? 'text-brand-700' : 'text-muted hover:text-ink'}`}
          >
            {option.label}
          </button>
        ))}
      </div>
    </ScrollRow>
  );
}

/** Bandeau sombre en tête des pages. */
export function PageBanner({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <section className="relative overflow-hidden bg-night text-white">
      <div className="container-page relative flex animate-fade-up flex-wrap items-center justify-between gap-5 py-10">
        <div>
          <h1 className="text-3xl font-extrabold sm:text-4xl">{title}</h1>
          {subtitle && <p className="mt-2 text-lg text-brand-200">{subtitle}</p>}
        </div>
        {children}
      </div>
    </section>
  );
}
