import {
  ENROLLMENT_SORT_LABELS,
  ENROLLMENT_SORTS,
  ENROLLMENT_STATUS_LABELS,
  ENROLLMENT_STATUSES,
  LEVEL_LABELS,
  LEVELS,
  type MyEnrollment,
  type MyEnrollmentPage,
} from '@formeo/shared';
import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query';
import { Award, BookOpen, CirclePlay, LayoutGrid, List, Trophy, X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { Link, useSearchParams } from 'react-router';
import { CourseCover } from '../components/CourseCover';
import { DownloadPdf } from '../components/DownloadPdf';
import { FavoriteButton } from '../components/FavoriteButton';
import { HoursAndPrice } from '../components/HoursAndPrice';
import { LevelBadge } from '../components/LevelBadge';
import { ownPaymentsPath, PaymentsButton } from '../components/PaymentsDialog';
import { CountUp, Reveal } from '../components/motion';
import { SearchField } from '../components/SearchField';
import { SearchSelect } from '../components/SearchSelect';
import { ownTimingPath, TimingButton } from '../components/TimingDetails';
import {
  EmptyState,
  ErrorState,
  PageBanner,
  ProgressBar,
  ProgressRing,
  SegmentedTabs,
  Spinner,
} from '../components/ui';
import { api } from '../lib/api';
import { formatDate, plural } from '../lib/format';
import { useMe, useTitle } from '../lib/hooks';

export const PAGE_SIZE = 12;

const learnPath = ({ course, state }: MyEnrollment) =>
  `/apprendre/${course.slug}/${state.nextLessonId}`;

const actionLabel = ({ state }: MyEnrollment) =>
  state.completedAt ? 'Revoir' : state.completedLessons ? 'Continuer' : 'Commencer';

function StatusChip({ item }: { item: MyEnrollment }) {
  const [label, color] = item.suspended
    ? ['Suspendue', 'bg-red-100 text-red-800']
    : item.state.completedAt
      ? ['Terminée', 'bg-emerald-100 text-emerald-800']
      : item.state.completedLessons
        ? ['En cours', 'bg-amber-100 text-amber-900']
        : ['À commencer', 'bg-white text-brand-800'];
  return (
    <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold shadow-card ${color}`}>
      {label}
    </span>
  );
}

/** La formation la plus récente encore en cours, à reprendre en un clic. */
function Resume({ item }: { item: MyEnrollment }) {
  const { course, state } = item;
  const started = state.completedLessons > 0;
  return (
    <section
      aria-label="À reprendre"
      className="card mb-8 flex animate-fade-up flex-col gap-5 overflow-hidden border-brand-300 p-5 shadow-lift md:flex-row md:items-center"
    >
      <CourseCover
        category={course.category.slug}
        level={course.level}
        className="h-36 shrink-0 rounded-xl md:w-60"
      />
      <div className="min-w-0 flex-1">
        <p className="eyebrow">{started ? 'Reprenez où vous en étiez' : 'Prêt à démarrer ?'}</p>
        <p className="mt-1 text-2xl font-extrabold">{course.title}</p>
        {item.nextLessonTitle && (
          <p className="text-muted">Prochaine leçon : {item.nextLessonTitle}</p>
        )}
        <p className="mt-2 flex flex-wrap items-center gap-3 text-sm text-muted">
          <LevelBadge level={course.level} />
          {plural(
            state.totalLessons - state.completedLessons,
            'leçon restante',
            'leçons restantes',
          )}
        </p>
      </div>
      <ProgressRing
        percent={state.percent}
        label="Progression de la formation à reprendre"
        className="size-20 self-center text-base"
      />
      <Link to={learnPath(item)} className="btn btn-primary btn-lg">
        <CirclePlay className="size-5" aria-hidden />
        {started ? 'Reprendre' : 'Démarrer'}
      </Link>
    </section>
  );
}

function EnrollmentCard({ item, list }: { item: MyEnrollment; list: boolean }) {
  const { course, state } = item;
  return (
    <article
      className={`card card-hover group flex h-full overflow-hidden ${list ? 'flex-col sm:flex-row' : 'flex-col'}`}
    >
      <div className={`relative shrink-0 ${list ? 'sm:w-52' : ''}`}>
        <CourseCover
          category={course.category.slug}
          level={course.level}
          className={list ? 'h-32 sm:h-full' : 'h-36'}
        />
        <div className="absolute top-3 left-3">
          <StatusChip item={item} />
        </div>
        <FavoriteButton course={course} className="absolute top-2.5 right-2.5" />
        <LevelBadge level={course.level} className="absolute bottom-3 left-3 shadow-card" />
      </div>
      <div
        className={`flex min-w-0 flex-1 gap-3 p-4 ${list ? 'flex-col lg:flex-row lg:items-center lg:gap-6' : 'flex-col'}`}
      >
        <div className={`flex min-w-0 flex-col gap-1 ${list ? 'flex-1' : ''}`}>
          <p className="truncate text-xs font-bold tracking-wider text-plum uppercase">
            {course.category.name}
          </p>
          <h2 className="text-lg leading-snug font-bold">
            <Link to={`/formations/${course.slug}`} className="hover:text-brand-600">
              {course.title}
            </Link>
          </h2>
          <p className="text-sm text-muted">
            {course.instructorName} · inscription le {formatDate(item.enrolledAt)}
          </p>
          <HoursAndPrice
            title={course.title}
            billing={item.billing}
            seconds={item.totalSeconds}
            finalSeconds={state.finalSeconds}
          >
            {!item.suspended && (
              <div className="mt-1 -ml-3 flex flex-wrap">
                <TimingButton path={ownTimingPath(course.slug)} title={course.title} />
                <PaymentsButton path={ownPaymentsPath(course.slug)} title={course.title} />
              </div>
            )}
          </HoursAndPrice>
          {!state.completedAt && item.nextLessonTitle && (
            <p className="line-clamp-1 text-sm">
              <span className="text-muted">Prochaine leçon : </span>
              {item.nextLessonTitle}
            </p>
          )}
        </div>
        <div className={`mt-auto space-y-3 ${list ? 'lg:mt-0 lg:w-72 lg:shrink-0' : ''}`}>
          <div className="space-y-1.5">
            <ProgressBar percent={state.percent} label={`Progression : ${course.title}`} />
            <p className="flex justify-between text-sm text-muted">
              <span>
                {state.completedLessons} / {state.totalLessons} leçons
              </span>
              <strong className="text-ink">{state.percent} %</strong>
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {state.nextLessonId && !item.suspended && (
              <Link to={learnPath(item)} className="btn btn-primary flex-1">
                {actionLabel(item)}
              </Link>
            )}
            {state.certificateCode && (
              <Link
                to={`/certificats/${state.certificateCode}`}
                className="btn btn-secondary flex-1"
              >
                <Award className="size-4" aria-hidden /> Certificat
              </Link>
            )}
          </div>
          {state.completedAt && !item.suspended && (
            <DownloadPdf
              slug={course.slug}
              className="btn btn-ghost w-full"
              label="Formation en PDF"
            />
          )}
        </div>
      </div>
    </article>
  );
}

/** Charge la suite quand le bas de la liste approche de l'écran. */
function useAutoLoad(active: boolean, load: () => void) {
  const sentinel = useRef<HTMLDivElement>(null);
  const callback = useRef(load);
  callback.current = load;
  useEffect(() => {
    if (!active || !sentinel.current || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => entries.some((entry) => entry.isIntersecting) && callback.current(),
      { rootMargin: '300px' },
    );
    observer.observe(sentinel.current);
    return () => observer.disconnect();
  }, [active]);
  return sentinel;
}

export function MyLearningPage() {
  useTitle('Mes formations');
  const me = useMe();
  // Les filtres restent dans l'adresse : on les retrouve au retour d'une leçon.
  const [params, setParams] = useSearchParams();
  const q = (params.get('q') ?? '').slice(0, 100);
  const status = ENROLLMENT_STATUSES.find((s) => s === params.get('etat')) ?? 'all';
  const level = LEVELS.find((l) => l === params.get('niveau')) ?? '';
  const category = (params.get('domaine') ?? '').slice(0, 80);
  const sort = ENROLLMENT_SORTS.find((s) => s === params.get('tri')) ?? 'recent';
  const list = params.get('vue') === 'liste';
  const update = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true, preventScrollReset: true });
  };
  const filtered = !!(q || level || category || status !== 'all');
  const clear = () =>
    setParams(list ? { vue: 'liste' } : {}, { replace: true, preventScrollReset: true });

  const search = new URLSearchParams(
    Object.entries({ q, status, level, category, sort }).filter(([, value]) => value),
  ).toString();
  const query = useInfiniteQuery({
    queryKey: ['enrollments', search],
    queryFn: ({ pageParam }) =>
      api<MyEnrollmentPage>(`/me/enrollments?${search}&page=${pageParam}&pageSize=${PAGE_SIZE}`),
    initialPageParam: 1,
    getNextPageParam: (last) =>
      last.page * last.pageSize < last.total ? last.page + 1 : undefined,
    placeholderData: keepPreviousData,
    // Au retour d'une leçon, les temps affichés sont relus.
    refetchOnMount: 'always',
  });
  const loadMore = () => {
    if (query.hasNextPage && !query.isFetching) void query.fetchNextPage();
  };
  // Après un échec, on attend un clic au lieu d'insister.
  const sentinel = useAutoLoad(
    !!query.hasNextPage && !query.isFetching && !query.isFetchNextPageError,
    loadMore,
  );

  if (query.isPending) return <Spinner />;
  const loaded = query.data?.pages ?? [];
  const first = loaded[0];
  if (!first) {
    return <ErrorState error={query.error!} onRetry={() => void query.refetch()} />;
  }
  const { counts, categories, resume } = first;
  // Une inscription ajoutée entre deux pages ne doit pas apparaître deux fois.
  const items = [
    ...new Map(loaded.flatMap((page) => page.items).map((item) => [item.course.id, item])).values(),
  ];
  const total = loaded.at(-1)!.total;
  const stats = [
    { icon: BookOpen, value: counts.active + counts.todo, label: 'à terminer' },
    { icon: Trophy, value: counts.done, label: counts.done > 1 ? 'terminées' : 'terminée' },
    { icon: Award, value: counts.certificates, label: 'certificats' },
  ];

  return (
    <>
      <PageBanner
        title={`Bonjour ${me.data?.name} 👋`}
        subtitle="Chaque leçon vous rapproche de votre objectif."
      >
        <dl className="flex gap-3">
          {stats.map(({ icon: Icon, value, label }) => (
            <div
              key={label}
              className="flex min-w-24 flex-col-reverse items-center rounded-2xl border border-white/15 bg-white/10 px-4 py-3 backdrop-blur"
            >
              <dt className="text-sm text-brand-200">{label}</dt>
              <dd className="flex items-center gap-2 text-2xl font-extrabold">
                <Icon className="size-5 text-glow" aria-hidden />
                <CountUp value={value} />
              </dd>
            </div>
          ))}
        </dl>
      </PageBanner>

      <div className="container-page py-8">
        {counts.all === 0 ? (
          <EmptyState title="Vous ne suivez pas encore de formation">
            <Link to="/formations" className="btn btn-primary">
              Explorer le catalogue
            </Link>
          </EmptyState>
        ) : (
          <>
            {resume?.state.nextLessonId && !filtered && <Resume item={resume} />}
            <div role="search" className="card space-y-4 p-4 sm:p-5">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
                <SearchField
                  label="Rechercher dans mes formations"
                  placeholder="Titre, domaine, formateur…"
                  value={q}
                  onChange={(value) => update('q', value)}
                  className="lg:flex-1"
                />
                <div className="grid gap-3 sm:grid-cols-3 lg:flex">
                  <SearchSelect
                    className="lg:!w-48"
                    aria-label="Niveau"
                    value={level}
                    options={[
                      { value: '', label: 'Tous les niveaux' },
                      ...LEVELS.map((l) => ({ value: l, label: LEVEL_LABELS[l] })),
                    ]}
                    onChange={(value) => update('niveau', value)}
                  />
                  <SearchSelect
                    className="lg:!w-52"
                    aria-label="Domaine"
                    value={category}
                    options={[
                      { value: '', label: 'Tous les domaines' },
                      ...categories.map((c) => ({ value: c.slug, label: c.name })),
                    ]}
                    onChange={(value) => update('domaine', value)}
                  />
                  <SearchSelect
                    className="lg:!w-64"
                    aria-label="Trier par"
                    value={sort}
                    options={ENROLLMENT_SORTS.map((s) => ({
                      value: s,
                      label: ENROLLMENT_SORT_LABELS[s],
                    }))}
                    onChange={(value) => update('tri', value === 'recent' ? '' : value)}
                  />
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
                <SegmentedTabs
                  label="État des formations"
                  value={status}
                  onChange={(value) => update('etat', value === 'all' ? '' : value)}
                  options={ENROLLMENT_STATUSES.map((s) => ({
                    value: s,
                    label: `${ENROLLMENT_STATUS_LABELS[s]} (${counts[s]})`,
                  }))}
                  className="max-w-full"
                />
                <div role="group" aria-label="Affichage" className="flex gap-1">
                  {[
                    { value: '', label: 'Grille', icon: LayoutGrid, active: !list },
                    { value: 'liste', label: 'Liste', icon: List, active: list },
                  ].map(({ value, label, icon: Icon, active }) => (
                    <button
                      key={label}
                      type="button"
                      aria-label={label}
                      title={label}
                      aria-pressed={active}
                      className={`icon-btn !rounded-lg ${active ? '!bg-brand-600 !text-white' : ''}`}
                      onClick={() => update('vue', value)}
                    >
                      <Icon className="size-5" aria-hidden />
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="my-5 flex flex-wrap items-center gap-3">
              <p role="status" className="text-lg font-bold">
                {plural(total, 'formation')}
              </p>
              {filtered && (
                <button type="button" className="btn btn-ghost btn-sm" onClick={clear}>
                  <X className="size-4" aria-hidden /> Effacer les filtres
                </button>
              )}
            </div>

            {items.length ? (
              <ul
                aria-busy={query.isFetching}
                className={`grid gap-6 transition-opacity ${query.isPlaceholderData ? 'opacity-50' : ''} ${list ? 'grid-cols-1' : 'sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'}`}
              >
                {items.map((item, i) => (
                  <li key={item.course.id}>
                    <Reveal delay={(i % 4) * 60} className="h-full">
                      <EnrollmentCard item={item} list={list} />
                    </Reveal>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState title="Aucune formation ne correspond">
                <button type="button" className="btn btn-primary" onClick={clear}>
                  Effacer les filtres
                </button>
              </EmptyState>
            )}

            <div ref={sentinel} className="mt-8 flex flex-col items-center gap-3">
              {query.isFetchingNextPage ? (
                <p role="status" className="font-semibold text-muted">
                  Chargement de la suite…
                </p>
              ) : query.hasNextPage ? (
                <>
                  {query.isFetchNextPageError && (
                    <p role="alert" className="text-red-700">
                      {query.error?.message}
                    </p>
                  )}
                  <button type="button" className="btn btn-secondary" onClick={loadMore}>
                    Charger plus ({items.length} sur {total})
                  </button>
                </>
              ) : (
                total > PAGE_SIZE && (
                  <p className="text-sm text-muted">Les {total} formations sont affichées.</p>
                )
              )}
            </div>
          </>
        )}
      </div>
    </>
  );
}
