import { COURSE_SORTS, LEVEL_LABELS, LEVELS, SORT_LABELS, type CourseList } from '@formeo/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { LayoutGrid, SlidersHorizontal, X } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router';
import { CourseGrid, CourseGridSkeleton } from '../components/CourseCard';
import { Pagination } from '../components/Pagination';
import { ScrollRow } from '../components/ScrollRow';
import { SearchField } from '../components/SearchField';
import { SearchSelect } from '../components/SearchSelect';
import { EmptyState, ErrorState, PageBanner } from '../components/ui';
import { api } from '../lib/api';
import { categoryTheme } from '../lib/categories';
import { plural } from '../lib/format';
import { useDomains, useTitle } from '../lib/hooks';

function FilterPill({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`inline-flex shrink-0 items-center gap-2 rounded-xl border px-4 py-2 font-semibold whitespace-nowrap transition-colors duration-200 active:scale-95 ${active ? 'border-brand-600 bg-brand-600 text-white' : 'border-line bg-white hover:border-brand-400 hover:bg-brand-50 hover:text-brand-700'}`}
    >
      {children}
    </button>
  );
}

function Labelled({ label, children }: { label: string; children: (id: string) => ReactNode }) {
  const id = useId();
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block text-sm font-bold text-muted">
        {label}
      </label>
      {children(id)}
    </div>
  );
}

export function CatalogPage() {
  useTitle('Catalogue');
  const [params, setParams] = useSearchParams();
  const domains = useDomains();
  // Sur téléphone, le niveau et le tri se déplient à la demande.
  const [open, setOpen] = useState(false);

  // Les paramètres inconnus ou invalides de l'URL sont ignorés.
  const q = (params.get('q') ?? '').slice(0, 100);
  const category = params.get('category') ?? '';
  const level = LEVELS.find((l) => l === params.get('level')) ?? '';
  const sort = COURSE_SORTS.find((s) => s === params.get('sort')) ?? 'popular';
  const page = Math.min(1000, Math.max(1, Math.trunc(Number(params.get('page'))) || 1));

  const search = new URLSearchParams(
    Object.entries({ q, category, level, sort, page: String(page) }).filter(([, v]) => v),
  ).toString();
  const query = useQuery({
    queryKey: ['courses', search],
    queryFn: () => api<CourseList>(`/courses?${search}`),
    placeholderData: keepPreviousData,
  });

  const update = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== 'page') next.delete('page');
    // La frappe ne remplit pas l'historique du navigateur.
    setParams(next, { preventScrollReset: key !== 'page', replace: key === 'q' });
  };
  // Le tri choisi est conservé quand on efface les filtres.
  const clear = () => setParams(sort === 'popular' ? {} : { sort }, { preventScrollReset: true });

  const pages = query.data ? Math.max(1, Math.ceil(query.data.total / query.data.pageSize)) : 1;
  const active: { key: string; label: string }[] = [];
  if (q) active.push({ key: 'q', label: `« ${q} »` });
  if (category) {
    const name = domains.find((c) => c.slug === category)?.name ?? category;
    active.push({ key: 'category', label: name });
  }
  if (level) active.push({ key: 'level', label: LEVEL_LABELS[level] });
  const folded = (level ? 1 : 0) + (sort === 'popular' ? 0 : 1);

  return (
    <>
      <PageBanner
        title={q ? `Résultats pour « ${q} »` : 'Toutes les formations'}
        subtitle="Trouvez la formation qui vous fera progresser."
      />
      <div className="container-page py-8">
        <div role="search" className="card space-y-4 p-4 shadow-lift sm:p-5">
          <div className="grid items-end gap-3 md:grid-cols-[minmax(0,1fr)_14rem_17rem]">
            <div className="flex items-end gap-2">
              <div className="min-w-0 flex-1 space-y-1">
                <p aria-hidden className="text-sm font-bold text-muted max-md:hidden">
                  Recherche
                </p>
                <SearchField
                  label="Rechercher dans le catalogue"
                  placeholder="Sujet, outil, domaine…"
                  value={q}
                  onChange={(value) => update('q', value)}
                />
              </div>
              <button
                type="button"
                className="btn btn-secondary h-[2.875rem] !px-3.5 md:hidden"
                aria-expanded={open}
                aria-label="Niveau et tri"
                onClick={() => setOpen(!open)}
              >
                <SlidersHorizontal className="size-5" aria-hidden />
                {folded > 0 && (
                  <span className="rounded-full bg-brand-600 px-1.5 text-xs text-white">
                    {folded}
                  </span>
                )}
              </button>
            </div>
            <div className={`grid gap-3 sm:grid-cols-2 md:contents ${open ? '' : 'max-md:hidden'}`}>
              <Labelled label="Niveau">
                {(id) => (
                  <SearchSelect
                    id={id}
                    value={level}
                    options={[
                      { value: '', label: 'Tous les niveaux' },
                      ...LEVELS.map((l) => ({ value: l, label: LEVEL_LABELS[l] })),
                    ]}
                    onChange={(value) => update('level', value)}
                  />
                )}
              </Labelled>
              <Labelled label="Trier par">
                {(id) => (
                  <SearchSelect
                    id={id}
                    value={sort}
                    options={COURSE_SORTS.map((s) => ({ value: s, label: SORT_LABELS[s] }))}
                    onChange={(value) => update('sort', value)}
                  />
                )}
              </Labelled>
            </div>
          </div>
          <ScrollRow className="border-t border-line pt-4" rowClassName="-m-1 p-1">
            <div role="group" aria-label="Domaine" className="flex gap-2">
              <FilterPill active={!category} onClick={() => update('category', '')}>
                <LayoutGrid className="size-4" aria-hidden />
                Tous les domaines
              </FilterPill>
              {domains.map((c) => {
                const { icon: Icon } = categoryTheme(c.slug);
                return (
                  <FilterPill
                    key={c.id}
                    active={category === c.slug}
                    onClick={() => update('category', c.slug)}
                  >
                    <Icon className="size-4" aria-hidden />
                    {c.name}
                    <span
                      className={`rounded-full px-1.5 text-xs font-bold ${category === c.slug ? 'bg-white/25' : 'bg-brand-100 text-brand-700'}`}
                    >
                      {c.courseCount}
                    </span>
                  </FilterPill>
                );
              })}
            </div>
          </ScrollRow>
        </div>

        <section aria-busy={query.isFetching} className="mt-6">
          <div className="mb-5 flex flex-wrap items-center gap-2">
            <p role="status" className="mr-2 text-lg font-bold">
              {query.data && plural(query.data.total, 'formation')}
            </p>
            {active.map((filter) => (
              <button
                key={filter.key}
                type="button"
                className="chip animate-pop hover:bg-brand-200"
                aria-label={`Retirer le filtre ${filter.label}`}
                onClick={() => update(filter.key, '')}
              >
                {filter.label}
                <X className="size-3.5" aria-hidden />
              </button>
            ))}
            {active.length > 0 && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={clear}>
                Tout effacer
              </button>
            )}
          </div>

          {query.isPending ? (
            <CourseGridSkeleton count={8} />
          ) : query.isError ? (
            <ErrorState error={query.error} onRetry={() => void query.refetch()} />
          ) : query.data.items.length === 0 ? (
            <EmptyState title="Aucune formation trouvée">
              <p className="text-muted">Essayez un autre mot ou retirez des filtres.</p>
              <button type="button" className="btn btn-primary" onClick={clear}>
                Réinitialiser la recherche
              </button>
            </EmptyState>
          ) : (
            <div className={`transition-opacity ${query.isPlaceholderData ? 'opacity-50' : ''}`}>
              <CourseGrid
                key={query.data.items.map((c) => c.id).join('-')}
                courses={query.data.items}
              />
            </div>
          )}

          <Pagination page={page} pages={pages} onChange={(n) => update('page', String(n))} />
        </section>
      </div>
    </>
  );
}
