import {
  courseUpdateSchema,
  LESSON_TYPE_LABELS,
  LEVEL_LABELS,
  LEVELS,
  MIN_HOURLY_RATE,
  moduleSchema,
  type Level,
  type ModuleOutline,
  type StudioCourse,
} from '@formeo/shared';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  Circle,
  Eye,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useConfirm } from '../../components/ConfirmDialog';
import { CourseActions } from '../../components/CourseActions';
import { SearchSelect } from '../../components/SearchSelect';
import { Alert, ErrorState, Field, SegmentedTabs, Spinner } from '../../components/ui';
import { ApiError } from '../../lib/api';
import { formatAr, formatDuration } from '../../lib/format';
import { useCategories, useTitle } from '../../lib/hooks';
import { lessonIcons } from '../CoursePage';
import { useCourseAction, useStudioCourse } from './hooks';

const lines = (value: string, separator: string | RegExp) =>
  value
    .split(separator)
    .map((v) => v.trim())
    .filter(Boolean);

function InfoForm({ course }: { course: StudioCourse }) {
  const categories = useCategories();
  const action = useCourseAction();
  const [values, setValues] = useState({
    title: course.title,
    subtitle: course.subtitle,
    categoryId: course.categoryId,
    level: course.level,
    language: course.language,
    description: course.description,
    outcomes: course.outcomes.join('\n'),
    skills: course.skills.join(', '),
    showPriceInLists: course.showPriceInLists,
    sessionCount: String(course.sessionCount),
    prerequisites: course.prerequisites,
    deliverable: course.deliverable,
    certificateEnabled: course.certificateEnabled,
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set = (patch: Partial<typeof values>) => {
    setValues({ ...values, ...patch });
    action.reset();
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const body = {
      ...values,
      // Un champ vide donne NaN, signalé par la validation.
      sessionCount: values.sessionCount.trim() ? Number(values.sessionCount) : Number.NaN,
      outcomes: lines(values.outcomes, '\n'),
      skills: lines(values.skills, ','),
    };
    const result = courseUpdateSchema.safeParse(body);
    if (!result.success) {
      // « outcomes.2 » est signalé sur le champ « outcomes ».
      setErrors(Object.fromEntries(result.error.issues.map((i) => [String(i.path[0]), i.message])));
      return;
    }
    setErrors({});
    action.mutate({
      path: `/courses/${course.id}`,
      method: 'PATCH',
      body,
      success: 'Modifications enregistrées.',
    });
  };
  const server = action.error instanceof ApiError ? action.error.fields : {};
  const error = (name: string) => errors[name] ?? server[name];

  return (
    <form onSubmit={submit} noValidate className="card grid gap-4 p-5 sm:grid-cols-2">
      <h2 className="text-xl font-bold sm:col-span-2">Présentation</h2>
      <div className="sm:col-span-2">
        <Field label="Titre" error={error('title')}>
          {(p) => (
            <input
              {...p}
              className="input"
              value={values.title}
              onChange={(e) => set({ title: e.target.value })}
            />
          )}
        </Field>
      </div>
      <div className="sm:col-span-2">
        <Field label="Sous-titre" error={error('subtitle')}>
          {(p) => (
            <input
              {...p}
              className="input"
              value={values.subtitle}
              onChange={(e) => set({ subtitle: e.target.value })}
            />
          )}
        </Field>
      </div>
      <Field label="Catégorie" error={error('categoryId')}>
        {(p) => (
          <SearchSelect
            {...p}
            value={String(values.categoryId)}
            options={(categories.data ?? []).map((c) => ({ value: String(c.id), label: c.name }))}
            onChange={(value) => set({ categoryId: Number(value) })}
          />
        )}
      </Field>
      <Field label="Niveau">
        {(p) => (
          <SearchSelect
            {...p}
            value={values.level}
            options={LEVELS.map((l) => ({ value: l, label: LEVEL_LABELS[l] }))}
            onChange={(value) => set({ level: value as Level })}
          />
        )}
      </Field>
      <Field label="Langue" error={error('language')}>
        {(p) => (
          <input
            {...p}
            className="input"
            value={values.language}
            onChange={(e) => set({ language: e.target.value })}
          />
        )}
      </Field>
      <Field label="Nombre de séances" error={error('sessionCount')} hint="0 si non précisé.">
        {(p) => (
          <input
            {...p}
            className="input"
            type="number"
            min={0}
            max={200}
            value={values.sessionCount}
            onChange={(e) => set({ sessionCount: e.target.value })}
          />
        )}
      </Field>
      <div className="sm:col-span-2">
        <Field label="Prérequis" error={error('prerequisites')}>
          {(p) => (
            <input
              {...p}
              className="input"
              value={values.prerequisites}
              onChange={(e) => set({ prerequisites: e.target.value })}
            />
          )}
        </Field>
      </div>
      <div className="sm:col-span-2">
        <Field
          label="Livrable"
          error={error('deliverable')}
          hint="Ce que le participant aura réalisé."
        >
          {(p) => (
            <input
              {...p}
              className="input"
              value={values.deliverable}
              onChange={(e) => set({ deliverable: e.target.value })}
            />
          )}
        </Field>
      </div>
      <Field label="Outils et compétences" error={error('skills')} hint="Séparés par des virgules.">
        {(p) => (
          <input
            {...p}
            className="input"
            value={values.skills}
            onChange={(e) => set({ skills: e.target.value })}
          />
        )}
      </Field>
      <div className="sm:col-span-2">
        <Field
          label="Description"
          error={error('description')}
          hint="Format Markdown. Obligatoire pour publier."
        >
          {(p) => (
            <textarea
              {...p}
              className="input"
              rows={5}
              value={values.description}
              onChange={(e) => set({ description: e.target.value })}
            />
          )}
        </Field>
      </div>
      <div className="sm:col-span-2">
        <Field
          label="Ce que les apprenants sauront faire"
          error={error('outcomes')}
          hint="Un objectif par ligne."
        >
          {(p) => (
            <textarea
              {...p}
              className="input"
              rows={4}
              value={values.outcomes}
              onChange={(e) => set({ outcomes: e.target.value })}
            />
          )}
        </Field>
      </div>
      {action.isError && (
        <div className="sm:col-span-2">
          <Alert>{action.error.message}</Alert>
        </div>
      )}
      <label className="flex cursor-pointer items-start gap-3 rounded-xl border-2 border-line p-4 transition-colors has-checked:border-brand-500 has-checked:bg-brand-50 sm:col-span-2">
        <input
          type="checkbox"
          className="mt-1 size-5 shrink-0 accent-brand-600"
          checked={values.certificateEnabled}
          onChange={(e) => set({ certificateEnabled: e.target.checked })}
          aria-describedby="certificate-hint"
        />
        <span>
          <span className="block font-semibold">
            Délivrer un certificat à la fin de la formation
          </span>
        </span>
      </label>
      <p id="certificate-hint" className="-mt-2 text-sm text-muted sm:col-span-2">
        Coché, le certificat est remis à qui termine toutes les leçons. Décoché, il n’y apparaît
        plus ; les certificats déjà délivrés restent vérifiables par leur adresse.
      </p>
      <label className="flex cursor-pointer items-start gap-3 rounded-xl border-2 border-line p-4 transition-colors has-checked:border-brand-500 has-checked:bg-brand-50 sm:col-span-2">
        <input
          type="checkbox"
          className="mt-1 size-5 shrink-0 accent-brand-600"
          checked={values.showPriceInLists}
          onChange={(e) => set({ showPriceInLists: e.target.checked })}
          aria-describedby="price-list-hint"
        />
        <span className="block font-semibold">
          Afficher le prix par heure (listes et fiche de la formation)
        </span>
      </label>
      <p id="price-list-hint" className="-mt-2 text-sm text-muted sm:col-span-2">
        Décoché par défaut : le prix par heure n’apparaît ni dans les listes ni en tête de la fiche,
        qui le donne seulement sous le prix total estimatif, à la demande. Les tarifs se règlent
        module par module dans l’onglet « Programme ».
      </p>
      <div className="sm:col-span-2">
        <button type="submit" className="btn btn-primary" disabled={action.isPending}>
          Enregistrer
        </button>
      </div>
    </form>
  );
}

function ModuleTitleForm({
  initial = '',
  submitLabel,
  pending,
  onSubmit,
  onCancel,
}: {
  initial?: string;
  submitLabel: string;
  pending: boolean;
  onSubmit: (title: string) => void;
  onCancel?: () => void;
}) {
  const [title, setTitle] = useState(initial);
  return (
    <form
      className="flex flex-1 flex-wrap gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit(title.trim());
      }}
    >
      <input
        className="input min-w-48 flex-1"
        aria-label="Titre du module"
        placeholder="Titre du module"
        required
        minLength={2}
        maxLength={120}
        value={title}
        onChange={(e) => setTitle(e.target.value)}
      />
      <button
        type="submit"
        className="btn btn-secondary btn-sm"
        disabled={pending || title.trim().length < 2}
      >
        {submitLabel}
      </button>
      {onCancel && (
        <button type="button" className="btn btn-ghost btn-sm" onClick={onCancel}>
          Annuler
        </button>
      )}
    </form>
  );
}

function MoveButtons({
  label,
  first,
  last,
  onMove,
}: {
  label: string;
  first: boolean;
  last: boolean;
  onMove: (d: 'up' | 'down') => void;
}) {
  return (
    <>
      <button
        type="button"
        className="icon-btn"
        aria-label={`Monter ${label}`}
        disabled={first}
        onClick={() => onMove('up')}
      >
        <ArrowUp className="size-4" aria-hidden />
      </button>
      <button
        type="button"
        className="icon-btn"
        aria-label={`Descendre ${label}`}
        disabled={last}
        onClick={() => onMove('down')}
      >
        <ArrowDown className="size-4" aria-hidden />
      </button>
    </>
  );
}

/** Tarif horaire d'un module ; vide, celui du formateur s'applique. */
function ModuleRate({ course, module }: { course: StudioCourse; module: ModuleOutline }) {
  const action = useCourseAction();
  const saved = module.ownRateAr === null ? '' : String(module.ownRateAr);
  const [value, setValue] = useState(saved);
  const [error, setError] = useState<string>();
  const changed = value.trim() !== saved;
  const minutes = module.lessons.reduce((total, lesson) => total + lesson.durationMinutes, 0);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const body = {
      title: module.title,
      description: module.description,
      hourlyRateAr: value.trim() ? Number(value) : null,
    };
    const result = moduleSchema.safeParse(body);
    if (!result.success) return setError(result.error.issues[0]?.message);
    setError(undefined);
    action.mutate({
      path: `/modules/${module.id}`,
      method: 'PATCH',
      body,
      success: 'Tarif du module enregistré.',
    });
  };
  const message = error ?? action.error?.message;

  return (
    <form onSubmit={submit} noValidate className="mt-3 rounded-xl bg-brand-50 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex flex-wrap items-center gap-2 text-sm font-semibold">
          Tarif par heure (Ar)
          <input
            className="input !w-40 !py-1.5"
            type="number"
            min={MIN_HOURLY_RATE}
            step={500}
            inputMode="numeric"
            aria-label={`Tarif par heure de ${module.title} (Ar)`}
            placeholder={course.defaultRateAr ? `Défaut : ${course.defaultRateAr}` : 'Non défini'}
            value={value}
            onChange={(e) => setValue(e.target.value)}
          />
        </label>
        {changed && (
          <button type="submit" className="btn btn-primary btn-sm" disabled={action.isPending}>
            Enregistrer
          </button>
        )}
        <p className="text-sm text-muted sm:ml-auto">
          {module.ownRateAr === null && module.hourlyRateAr !== null && 'Tarif du formateur · '}
          {module.priceAr !== null
            ? `${formatAr(module.priceAr)} pour ${formatDuration(minutes)}`
            : minutes
              ? 'Prix non défini'
              : 'Aucune leçon'}
        </p>
      </div>
      {message && (
        <p role="alert" className="mt-1 text-sm font-semibold text-red-700">
          {message}
        </p>
      )}
    </form>
  );
}

function ModuleEditor({
  course,
  module,
  index,
}: {
  course: StudioCourse;
  module: ModuleOutline;
  index: number;
}) {
  const action = useCourseAction();
  const confirm = useConfirm();
  const [renaming, setRenaming] = useState(false);

  const move = (path: string) => (direction: 'up' | 'down') =>
    action.mutate({ path: `${path}/move`, method: 'POST', body: { direction } });
  const remove = async (path: string, title: string, message: string, success: string) => {
    if (await confirm({ title, message, confirmLabel: 'Supprimer' })) {
      action.mutate({ path, method: 'DELETE', success });
    }
  };

  return (
    <li className="card animate-fade-up p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-2">
        {renaming ? (
          <ModuleTitleForm
            initial={module.title}
            submitLabel="Renommer"
            pending={action.isPending}
            onCancel={() => setRenaming(false)}
            onSubmit={(title) =>
              action.mutate(
                {
                  path: `/modules/${module.id}`,
                  method: 'PATCH',
                  body: { title, description: module.description },
                },
                { onSuccess: () => setRenaming(false) },
              )
            }
          />
        ) : (
          <>
            <h3 className="flex-1 text-lg font-bold">
              {index + 1}. {module.title}
            </h3>
            <button
              type="button"
              className="icon-btn"
              aria-label={`Renommer ${module.title}`}
              onClick={() => setRenaming(true)}
            >
              <Pencil className="size-4" aria-hidden />
            </button>
            <MoveButtons
              label={module.title}
              first={index === 0}
              last={index === course.modules.length - 1}
              onMove={move(`/modules/${module.id}`)}
            />
            <button
              type="button"
              className="icon-btn"
              aria-label={`Supprimer ${module.title}`}
              onClick={() =>
                remove(
                  `/modules/${module.id}`,
                  'Supprimer ce module ?',
                  `« ${module.title} » et toutes ses leçons seront supprimés.`,
                  'Module supprimé.',
                )
              }
            >
              <Trash2 className="size-4" aria-hidden />
            </button>
          </>
        )}
      </div>

      <ModuleRate key={module.ownRateAr ?? 'defaut'} course={course} module={module} />

      <ul className="mt-2 divide-y divide-line">
        {module.lessons.map((lesson, i) => {
          const Icon = lessonIcons[lesson.type];
          return (
            <li key={lesson.id} className="flex items-center gap-2 py-1.5">
              <Icon className="size-5 shrink-0 text-brand-600" aria-hidden />
              <Link
                to={`/studio/${course.id}/lecons/${lesson.id}`}
                className="min-w-0 flex-1 hover:text-brand-600 hover:underline"
              >
                {lesson.title}
                <span className="ml-2 text-sm text-muted">
                  {LESSON_TYPE_LABELS[lesson.type]} · {formatDuration(lesson.durationMinutes)}
                </span>
              </Link>
              <MoveButtons
                label={lesson.title}
                first={i === 0}
                last={i === module.lessons.length - 1}
                onMove={move(`/lessons/${lesson.id}`)}
              />
              <button
                type="button"
                className="icon-btn"
                aria-label={`Supprimer ${lesson.title}`}
                onClick={() =>
                  remove(
                    `/lessons/${lesson.id}`,
                    'Supprimer cette leçon ?',
                    `« ${lesson.title} » sera supprimée.`,
                    'Leçon supprimée.',
                  )
                }
              >
                <Trash2 className="size-4" aria-hidden />
              </button>
            </li>
          );
        })}
      </ul>
      {action.isError && <Alert>{action.error.message}</Alert>}
      <Link
        to={`/studio/${course.id}/modules/${module.id}/lecon`}
        className="btn btn-secondary btn-sm mt-3"
      >
        <Plus className="size-4" aria-hidden /> Ajouter une leçon
      </Link>
    </li>
  );
}

/** Ce qui manque avant de publier, et ce qui rendrait la fiche plus attrayante. */
function Checklist({ course }: { course: StudioCourse }) {
  const items = [
    { label: 'Au moins une leçon', done: course.lessonCount > 0, required: true },
    { label: 'Une description', done: !!course.description.trim(), required: true },
    { label: 'Des objectifs d’apprentissage', done: course.outcomes.length > 0, required: false },
    { label: 'Des outils et compétences', done: course.skills.length > 0, required: false },
  ];
  const percent = Math.round((items.filter((i) => i.done).length / items.length) * 100);
  return (
    <aside
      aria-label="Préparation de la formation"
      className="card h-fit space-y-4 p-5 lg:sticky lg:top-24"
    >
      <div>
        <h2 className="text-lg font-bold">Préparation</h2>
        <p className="text-sm text-muted">{percent} % complétée</p>
      </div>
      <div aria-hidden className="h-2 overflow-hidden rounded-full bg-brand-100">
        <div
          className="h-full rounded-full bg-brand-gradient transition-[width] duration-700 ease-out-soft"
          style={{ width: `${percent}%` }}
        />
      </div>
      <ul className="space-y-2.5">
        {items.map((item) => (
          <li key={item.label} className="flex items-start gap-3">
            {item.done ? (
              <span className="flex size-6 shrink-0 animate-pop items-center justify-center rounded-full bg-emerald-500 text-white">
                <Check className="size-3.5" strokeWidth={3.5} aria-hidden />
              </span>
            ) : (
              <Circle className="size-6 shrink-0 text-brand-300" aria-hidden />
            )}
            <span className={item.done ? 'text-muted' : 'font-semibold'}>
              {item.label}
              <span className="sr-only">{item.done ? ' : fait' : ' : à faire'}</span>
              {!item.required && (
                <span className="block text-sm font-normal text-muted">Conseillé</span>
              )}
            </span>
          </li>
        ))}
      </ul>
    </aside>
  );
}

function Editor({ course }: { course: StudioCourse }) {
  const publish = useCourseAction();
  const addModule = useCourseAction();
  const [formKey, setFormKey] = useState(0);
  const [tab, setTab] = useState<'program' | 'info'>('program');
  const navigate = useNavigate();

  return (
    <>
      <section className="bg-night text-white">
        <div className="container-page animate-fade-up space-y-4 py-8">
          <Link
            to="/studio"
            className="inline-flex items-center gap-1 font-semibold text-brand-200 hover:text-white"
          >
            <ArrowLeft className="size-4" aria-hidden /> Mes formations créées
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="flex-1 basis-full text-3xl font-extrabold md:basis-0">{course.title}</h1>
            <span
              className={`chip ${course.suspended ? '!bg-red-200 !text-red-950' : course.published ? '!bg-emerald-300 !text-emerald-950' : '!bg-amber-300 !text-amber-950'}`}
            >
              {course.suspended ? 'Suspendue' : course.published ? 'Publiée' : 'Brouillon'}
            </span>
            <Link to={`/formations/${course.slug}`} className="btn btn-glass">
              <Eye className="size-4" aria-hidden /> Aperçu
            </Link>
            <CourseActions
              course={course}
              buttonClass="btn btn-glass btn-sm"
              onDeleted={() => navigate('/studio')}
            />
            <button
              type="button"
              className={`btn ${course.published ? 'btn-glass' : 'btn-light'}`}
              disabled={publish.isPending}
              onClick={() =>
                publish.mutate({
                  path: `/courses/${course.id}`,
                  method: 'PATCH',
                  body: { published: !course.published },
                  success: course.published
                    ? 'Formation retirée du catalogue.'
                    : 'Formation publiée !',
                })
              }
            >
              {course.published ? 'Retirer du catalogue' : 'Publier'}
            </button>
          </div>
        </div>
      </section>

      <div className="container-page grid grid-cols-1 gap-8 py-8 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="space-y-6">
          {publish.isError && <Alert>{publish.error.message}</Alert>}
          <SegmentedTabs
            label="Partie à modifier"
            value={tab}
            onChange={setTab}
            options={[
              { value: 'program', label: 'Programme' },
              { value: 'info', label: 'Présentation' },
            ]}
            className="w-full sm:w-fit"
          />

          {/* Les deux parties restent montées : rien n'est perdu en changeant d'onglet. */}
          <section hidden={tab !== 'program'} className="animate-fade-up space-y-4">
            <div className="card flex flex-wrap items-center justify-between gap-3 p-4">
              <p>
                <span className="block font-bold">
                  Prix estimatif :{' '}
                  {course.price.totalAr === null ? 'Non défini' : formatAr(course.price.totalAr)}
                </span>
                <span className="text-sm text-muted">
                  Un module sans tarif prend celui du formateur :{' '}
                  {course.defaultRateAr
                    ? `${formatAr(course.defaultRateAr)} / heure`
                    : 'non défini'}
                  .
                </span>
              </p>
              <Link to="/studio/heures" className="btn btn-secondary btn-sm">
                Tarif du formateur
              </Link>
            </div>
            <ol className="space-y-4">
              {course.modules.map((module, index) => (
                <ModuleEditor key={module.id} course={course} module={module} index={index} />
              ))}
            </ol>
            <div className="card flex flex-col gap-3 border-2 border-dashed border-brand-300 bg-brand-50 p-5 shadow-none">
              <p className="font-bold">
                {course.modules.length
                  ? 'Ajouter un module'
                  : 'Commencez par créer un premier module'}
              </p>
              <div className="flex">
                <ModuleTitleForm
                  key={formKey}
                  submitLabel="Ajouter le module"
                  pending={addModule.isPending}
                  onSubmit={(title) =>
                    addModule.mutate(
                      {
                        path: `/courses/${course.id}/modules`,
                        method: 'POST',
                        body: { title },
                        success: 'Module ajouté.',
                      },
                      { onSuccess: () => setFormKey((k) => k + 1) },
                    )
                  }
                />
              </div>
            </div>
            {addModule.isError && <Alert>{addModule.error.message}</Alert>}
          </section>

          <div hidden={tab !== 'info'} className="animate-fade-up space-y-6">
            <InfoForm course={course} />
          </div>
        </div>
        <Checklist course={course} />
      </div>
    </>
  );
}

export function StudioCoursePage() {
  const { courseId = '' } = useParams();
  const query = useStudioCourse(courseId);
  useTitle(query.data ? `Studio : ${query.data.title}` : 'Studio');
  if (query.isPending) return <Spinner />;
  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  return <Editor key={query.data.id} course={query.data} />;
}
