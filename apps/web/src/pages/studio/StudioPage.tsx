import {
  courseCreateSchema,
  LEVEL_LABELS,
  LEVELS,
  type Level,
  type StudioCourse,
  type StudioCourseSummary,
} from '@formeo/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BookOpen, Eye, EyeOff, PenTool, Plus, Users } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { CourseActions, TrashActions } from '../../components/CourseActions';
import { CourseCover } from '../../components/CourseCover';
import { LevelBadge } from '../../components/LevelBadge';
import { CountUp, Reveal } from '../../components/motion';
import { Pagination } from '../../components/Pagination';
import { SearchField } from '../../components/SearchField';
import { fold, SearchSelect } from '../../components/SearchSelect';
import { useToast } from '../../components/Toast';
import {
  Alert,
  EmptyState,
  ErrorState,
  Field,
  PageBanner,
  Spinner,
  SegmentedTabs,
} from '../../components/ui';
import { api, ApiError } from '../../lib/api';
import { formatDate, formatHourlyPrice, plural } from '../../lib/format';
import { useCategories, useTitle } from '../../lib/hooks';
import { invalidateContent, useCourseAction } from './hooks';

function CreateForm({ onCancel }: { onCancel: () => void }) {
  const categories = useCategories();
  const client = useQueryClient();
  const navigate = useNavigate();
  const notify = useToast();
  const [values, setValues] = useState({
    title: '',
    subtitle: '',
    categoryId: 0,
    level: 'BEGINNER' as Level,
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const create = useMutation({
    mutationFn: () => api<StudioCourse>('/studio/courses', { method: 'POST', body: values }),
    onSuccess: async (course) => {
      notify('Formation créée. Ajoutez maintenant son programme.');
      await invalidateContent(client);
      await navigate(`/studio/${course.id}`);
    },
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const result = courseCreateSchema.safeParse(values);
    if (!result.success) {
      setErrors(Object.fromEntries(result.error.issues.map((i) => [i.path.join('.'), i.message])));
      return;
    }
    setErrors({});
    create.mutate();
  };
  const server = create.error instanceof ApiError ? create.error.fields : {};

  return (
    <form
      onSubmit={submit}
      noValidate
      className="card mb-8 grid animate-slide-down gap-4 border-brand-300 p-6 shadow-lift sm:grid-cols-2"
    >
      <div className="sm:col-span-2">
        <h2 className="text-2xl font-bold">Nouvelle formation</h2>
        <p className="text-muted">
          Quatre informations suffisent pour démarrer ; tout reste modifiable.
        </p>
      </div>
      <Field label="Titre" error={errors.title ?? server.title}>
        {(p) => (
          <input
            {...p}
            autoFocus
            className="input"
            placeholder="Ex. : Initiation à la photographie"
            value={values.title}
            onChange={(e) => setValues({ ...values, title: e.target.value })}
          />
        )}
      </Field>
      <Field label="Sous-titre" error={errors.subtitle ?? server.subtitle}>
        {(p) => (
          <input
            {...p}
            className="input"
            placeholder="La promesse de la formation en une phrase"
            value={values.subtitle}
            onChange={(e) => setValues({ ...values, subtitle: e.target.value })}
          />
        )}
      </Field>
      <Field label="Catégorie" error={errors.categoryId ?? server.categoryId}>
        {(p) => (
          <SearchSelect
            {...p}
            value={String(values.categoryId)}
            options={(categories.data ?? []).map((c) => ({ value: String(c.id), label: c.name }))}
            onChange={(value) => setValues({ ...values, categoryId: Number(value) })}
          />
        )}
      </Field>
      <Field label="Niveau">
        {(p) => (
          <SearchSelect
            {...p}
            value={values.level}
            options={LEVELS.map((l) => ({ value: l, label: LEVEL_LABELS[l] }))}
            onChange={(value) => setValues({ ...values, level: value as Level })}
          />
        )}
      </Field>
      {create.isError && (
        <div className="sm:col-span-2">
          <Alert>{create.error.message}</Alert>
        </div>
      )}
      <div className="flex gap-3 sm:col-span-2">
        <button type="submit" className="btn btn-primary" disabled={create.isPending}>
          Créer
        </button>
        <button type="button" className="btn btn-ghost" onClick={onCancel}>
          Annuler
        </button>
      </div>
    </form>
  );
}

const PAGE_SIZE = 8;

/** Titre, domaine, niveau ou état. */
export function searchCourses(courses: StudioCourseSummary[], search: string) {
  const words = fold(search).split(/\s+/).filter(Boolean);
  if (!words.length) return courses;
  return courses.filter((course) => {
    const state = course.suspended ? 'Suspendue' : course.published ? 'Publiée' : 'Brouillon';
    const text = fold(
      `${course.title} ${course.category.name} ${LEVEL_LABELS[course.level]} ${state}`,
    );
    return words.every((word) => text.includes(word));
  });
}

/** Montre ou masque le prix d'une formation dans les listes. */
function PriceVisibility({ course }: { course: StudioCourseSummary }) {
  const action = useCourseAction();
  const shown = course.showPriceInLists;
  const Icon = shown ? Eye : EyeOff;
  return (
    <button
      type="button"
      aria-pressed={shown}
      disabled={action.isPending}
      title="Prix par heure dans les listes et sur la fiche"
      className="btn btn-ghost btn-sm -ml-3"
      onClick={() =>
        action.mutate({
          path: `/courses/${course.id}`,
          method: 'PATCH',
          body: { showPriceInLists: !shown },
          success: shown ? 'Prix par heure masqué.' : 'Prix par heure affiché.',
        })
      }
    >
      <Icon className="size-4" aria-hidden />
      {shown ? 'Prix par heure affiché' : 'Prix par heure masqué'}
    </button>
  );
}

/** Même réglage pour toutes les formations du studio. */
function PriceDisplayAll({ courses }: { courses: StudioCourseSummary[] }) {
  const client = useQueryClient();
  const notify = useToast();
  const shown = courses.filter((course) => course.showPriceInLists).length;
  const apply = useMutation({
    mutationFn: (show: boolean) => api('/studio/price-display', { method: 'POST', body: { show } }),
    onSuccess: async (_result, show) => {
      notify(show ? 'Prix par heure affichés.' : 'Prix par heure masqués.');
      await invalidateContent(client);
    },
  });
  return (
    <section
      aria-label="Prix par heure"
      className="card mb-5 flex flex-wrap items-center justify-between gap-3 p-4"
    >
      <p>
        <span className="block font-bold">Prix par heure dans les listes et les fiches</span>
        <span className="text-sm text-muted">
          Affiché pour {shown} formation{shown > 1 ? 's' : ''} sur {courses.length}. Masqué par
          défaut ; la fiche le donne alors seulement sous le total estimatif.
        </span>
      </p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          disabled={apply.isPending || shown === courses.length}
          onClick={() => apply.mutate(true)}
        >
          <Eye className="size-4" aria-hidden /> Tout afficher
        </button>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          disabled={apply.isPending || shown === 0}
          onClick={() => apply.mutate(false)}
        >
          <EyeOff className="size-4" aria-hidden /> Tout masquer
        </button>
      </div>
      {apply.isError && <Alert>{apply.error.message}</Alert>}
    </section>
  );
}

function TrashList({ courses }: { courses: StudioCourseSummary[] }) {
  return (
    <ul className="space-y-3">
      {courses.map((course) => (
        <li key={course.id} className="card flex flex-wrap items-center justify-between gap-4 p-4">
          <div>
            <h2 className="text-lg font-bold">{course.title}</h2>
            <p className="text-sm text-muted">
              {LEVEL_LABELS[course.level]} · {plural(course.enrollmentCount, 'inscrit')} · supprimée
              le {formatDate(course.deletedAt!)}
            </p>
          </div>
          <TrashActions course={course} />
        </li>
      ))}
    </ul>
  );
}

export function StudioPage() {
  useTitle('Studio formateur');
  const [creating, setCreating] = useState(false);
  // La recherche et la page restent dans l'adresse : on les retrouve au retour.
  const [params, setParams] = useSearchParams();
  const view = params.get('vue') === 'corbeille' ? 'trash' : 'active';
  const search = (params.get('q') ?? '').slice(0, 100);
  const asked = Math.max(1, Math.trunc(Number(params.get('page'))) || 1);
  const show = (patch: Record<string, string>) => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries({ page: '', ...patch })) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    // Changer de page ramène en haut ; chercher ne fait pas bouger l'écran.
    setParams(next, { replace: !patch.page, preventScrollReset: !patch.page });
  };
  const query = useQuery({
    queryKey: ['studio', 'list'],
    queryFn: async () => (await api<{ items: StudioCourseSummary[] }>('/studio/courses')).items,
  });
  const trash = useQuery({
    queryKey: ['studio', 'list', 'trash'],
    queryFn: async () =>
      (await api<{ items: StudioCourseSummary[] }>('/studio/courses?trash=1')).items,
  });
  if (query.isPending) return <Spinner />;
  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;

  const stats = [
    { icon: BookOpen, value: query.data.length, label: 'formations' },
    {
      icon: Eye,
      value: query.data.filter((c) => c.published && !c.suspended).length,
      label: 'publiées',
    },
    {
      icon: Users,
      value: query.data.reduce((t, c) => t + c.enrollmentCount, 0),
      label: 'inscriptions',
    },
  ];

  const list = view === 'trash' ? trash : query;
  const found = searchCourses(list.data ?? [], search);
  const pages = Math.max(1, Math.ceil(found.length / PAGE_SIZE));
  // Après une suppression, la dernière page peut ne plus exister.
  const page = Math.min(asked, pages);
  const first = (page - 1) * PAGE_SIZE;
  const items = found.slice(first, first + PAGE_SIZE);

  return (
    <>
      <PageBanner title="Studio formateur" subtitle="Créez, organisez et publiez vos formations.">
        <button
          type="button"
          className="btn btn-light btn-lg"
          disabled={creating}
          onClick={() => setCreating(true)}
        >
          <Plus className="size-5" aria-hidden /> Nouvelle formation
        </button>
      </PageBanner>
      <div className="container-page py-8">
        <dl className="mb-8 grid grid-cols-3 gap-3 sm:gap-5">
          {stats.map(({ icon: Icon, value, label }) => (
            <div
              key={label}
              className="card flex animate-fade-up flex-col items-center gap-2 p-4 sm:flex-row sm:gap-4 sm:p-5"
            >
              <span className="flex size-12 items-center justify-center rounded-xl bg-brand-100">
                <Icon className="size-6 text-brand-600" aria-hidden />
              </span>
              <div className="flex flex-col-reverse items-center sm:items-start">
                <dt className="text-sm text-muted">{label}</dt>
                <dd className="text-3xl font-extrabold">
                  <CountUp value={value} />
                </dd>
              </div>
            </div>
          ))}
        </dl>
        {creating && <CreateForm onCancel={() => setCreating(false)} />}
        {query.data.length > 0 && <PriceDisplayAll courses={query.data} />}
        <div className="mb-5 flex flex-col gap-3 md:flex-row md:items-center">
          <SegmentedTabs
            label="Formations affichées"
            value={view}
            onChange={(next) => show({ vue: next === 'trash' ? 'corbeille' : '' })}
            options={[
              { value: 'active', label: `Formations (${query.data.length})` },
              { value: 'trash', label: `Corbeille (${trash.data?.length ?? 0})` },
            ]}
            className="w-full md:w-fit"
          />
          <SearchField
            label="Rechercher dans le studio"
            placeholder="Titre, domaine, niveau ou état…"
            value={search}
            onChange={(q) => show({ q })}
            className="md:ml-auto md:w-96"
          />
        </div>
        {list.isPending ? (
          <Spinner />
        ) : list.isError ? (
          <ErrorState error={list.error} onRetry={() => void list.refetch()} />
        ) : found.length === 0 ? (
          search ? (
            <EmptyState title="Aucune formation trouvée">
              <button type="button" className="btn btn-primary" onClick={() => show({ q: '' })}>
                Effacer la recherche
              </button>
            </EmptyState>
          ) : view === 'trash' ? (
            <EmptyState title="La corbeille est vide" />
          ) : (
            <EmptyState title="Vous n’avez pas encore de formation">
              <button type="button" className="btn btn-primary" onClick={() => setCreating(true)}>
                Créer ma première formation
              </button>
            </EmptyState>
          )
        ) : (
          <>
            <p role="status" className="mb-3 font-semibold text-muted">
              {plural(found.length, 'formation')}
              {found.length > PAGE_SIZE && ` · ${first + 1} à ${first + items.length} affichées`}
            </p>
            {view === 'trash' ? (
              <TrashList courses={items} />
            ) : (
              <ul className="space-y-4">
                {items.map((course) => (
                  <li key={course.id}>
                    <Reveal>
                      <article className="card card-hover group flex flex-col gap-4 p-4 sm:flex-row sm:items-center">
                        <CourseCover
                          category={course.category.slug}
                          level={course.level}
                          className="h-28 shrink-0 rounded-xl sm:w-44"
                        />
                        <div className="min-w-0 flex-1">
                          <span
                            className={`chip ${course.suspended ? '!bg-red-100 !text-red-800' : course.published ? '!bg-emerald-100 !text-emerald-800' : '!bg-amber-100 !text-amber-900'}`}
                          >
                            <span
                              aria-hidden
                              className={`size-2 rounded-full ${course.suspended ? 'bg-red-600' : course.published ? 'bg-emerald-500' : 'bg-amber-500'}`}
                            />
                            {course.suspended
                              ? 'Suspendue'
                              : course.published
                                ? 'Publiée'
                                : 'Brouillon'}
                          </span>
                          <LevelBadge level={course.level} className="mt-1.5 ml-2" />
                          <h2 className="mt-1.5 text-xl font-bold">{course.title}</h2>
                          <p className="text-sm text-muted">
                            Prix par heure : {formatHourlyPrice(course.price)} ·{' '}
                            {plural(course.lessonCount, 'leçon')} ·{' '}
                            {plural(course.enrollmentCount, 'inscrit')} · modifiée le{' '}
                            {formatDate(course.updatedAt)}
                          </p>
                          <PriceVisibility course={course} />
                        </div>
                        <div className="flex flex-col gap-2 sm:items-end">
                          <div className="flex gap-2">
                            <Link
                              to={`/formations/${course.slug}`}
                              className="btn btn-ghost btn-sm flex-1"
                            >
                              Aperçu
                            </Link>
                            <Link
                              to={`/studio/${course.id}`}
                              className="btn btn-primary btn-sm flex-1"
                            >
                              <PenTool className="size-4" aria-hidden /> Modifier
                            </Link>
                          </div>
                          <CourseActions course={course} className="relative sm:justify-end" />
                        </div>
                      </article>
                    </Reveal>
                  </li>
                ))}
              </ul>
            )}
            <Pagination page={page} pages={pages} onChange={(n) => show({ page: String(n) })} />
          </>
        )}
      </div>
    </>
  );
}
