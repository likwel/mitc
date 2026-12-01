import {
  LESSON_TYPE_LABELS,
  LESSON_TYPES,
  lessonSchema,
  type LessonType,
  type StudioLesson,
} from '@formeo/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Plus, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useBlocker, useNavigate, useParams } from 'react-router';
import { useConfirm } from '../../components/ConfirmDialog';
import { MarkdownEditor } from '../../components/MarkdownEditor';
import { useToast } from '../../components/Toast';
import { Alert, ErrorState, Field, Spinner } from '../../components/ui';
import { api, ApiError } from '../../lib/api';
import { useTitle } from '../../lib/hooks';
import { lessonIcons } from '../CoursePage';
import { invalidateContent } from './hooks';

/** Les clés locales gardent les champs en place quand on retire une ligne. */
let nextKey = 0;
const newKey = () => ++nextKey;
const newChoice = (isCorrect = false) => ({ key: newKey(), label: '', isCorrect });
const newQuestion = () => ({
  key: newKey(),
  prompt: '',
  explanation: '',
  choices: [newChoice(true), newChoice()],
});
type Question = ReturnType<typeof newQuestion>;

function QuestionsEditor({
  questions,
  errors,
  onChange,
}: {
  questions: Question[];
  errors: Record<string, string>;
  onChange: (questions: Question[]) => void;
}) {
  const update = (key: number, patch: Partial<Question>) =>
    onChange(questions.map((q) => (q.key === key ? { ...q, ...patch } : q)));

  return (
    <div className="space-y-4">
      <h2 className="text-xl font-bold">Questions</h2>
      {errors.questions && <Alert>{errors.questions}</Alert>}
      {questions.map((question, i) => {
        const messages = Object.entries(errors)
          .filter(([path]) => path.startsWith(`questions.${i}.`))
          .map(([, message]) => message);
        return (
          <fieldset key={question.key} className="card space-y-3 p-4">
            <legend className="sr-only">Question {i + 1}</legend>
            <div className="flex gap-2">
              <input
                className="input font-semibold"
                aria-label={`Énoncé de la question ${i + 1}`}
                placeholder={`Question ${i + 1}`}
                value={question.prompt}
                onChange={(e) => update(question.key, { prompt: e.target.value })}
              />
              <button
                type="button"
                className="icon-btn"
                aria-label={`Supprimer la question ${i + 1}`}
                onClick={() => onChange(questions.filter((q) => q.key !== question.key))}
              >
                <Trash2 className="size-4" aria-hidden />
              </button>
            </div>
            <p className="text-sm text-muted">Cochez la bonne réponse.</p>
            {question.choices.map((choice, c) => (
              <div key={choice.key} className="flex items-center gap-2">
                <input
                  type="radio"
                  className="size-4 shrink-0 accent-brand-600"
                  name={`correct-${question.key}`}
                  aria-label={`Réponse ${c + 1} correcte`}
                  checked={choice.isCorrect}
                  onChange={() =>
                    update(question.key, {
                      choices: question.choices.map((x) => ({
                        ...x,
                        isCorrect: x.key === choice.key,
                      })),
                    })
                  }
                />
                <input
                  className="input"
                  aria-label={`Texte de la réponse ${c + 1}`}
                  placeholder={`Réponse ${c + 1}`}
                  value={choice.label}
                  onChange={(e) =>
                    update(question.key, {
                      choices: question.choices.map((x) =>
                        x.key === choice.key ? { ...x, label: e.target.value } : x,
                      ),
                    })
                  }
                />
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={`Retirer la réponse ${c + 1}`}
                  disabled={question.choices.length <= 2}
                  onClick={() =>
                    update(question.key, {
                      choices: question.choices.filter((x) => x.key !== choice.key),
                    })
                  }
                >
                  <Trash2 className="size-4" aria-hidden />
                </button>
              </div>
            ))}
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              disabled={question.choices.length >= 8}
              onClick={() => update(question.key, { choices: [...question.choices, newChoice()] })}
            >
              <Plus className="size-4" aria-hidden /> Ajouter une réponse
            </button>
            <input
              className="input"
              aria-label={`Explication de la question ${i + 1}`}
              placeholder="Explication affichée après réussite (facultatif)"
              value={question.explanation}
              onChange={(e) => update(question.key, { explanation: e.target.value })}
            />
            {messages.length > 0 && <Alert>{[...new Set(messages)].join(' ')}</Alert>}
          </fieldset>
        );
      })}
      <button
        type="button"
        className="btn btn-secondary"
        onClick={() => onChange([...questions, newQuestion()])}
      >
        <Plus className="size-4" aria-hidden /> Ajouter une question
      </button>
    </div>
  );
}

function LessonForm({
  courseId,
  moduleId,
  lesson,
}: {
  courseId: string;
  moduleId?: string;
  lesson?: StudioLesson;
}) {
  const navigate = useNavigate();
  const client = useQueryClient();
  const notify = useToast();
  const [values, setValues] = useState(() => ({
    title: lesson?.title ?? '',
    type: lesson?.type ?? ('READING' as LessonType),
    durationMinutes: String(lesson?.durationMinutes ?? 10),
    content: lesson?.content ?? '',
    videoUrl: lesson?.videoUrl ?? '',
  }));
  const [questions, setQuestions] = useState<Question[]>(() =>
    lesson?.questions.length
      ? lesson.questions.map((q) => ({
          ...q,
          key: newKey(),
          choices: q.choices.map((c) => ({ ...c, key: newKey() })),
        }))
      : [newQuestion()],
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set = (patch: Partial<typeof values>) => setValues((current) => ({ ...current, ...patch }));
  /** Ce qui était enregistré à l'ouverture, pour ne rien perdre par mégarde. */
  const content = JSON.stringify([values, questions]);
  const [initial] = useState(content);
  const saved = useRef(false);
  const dirty = content !== initial;
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      if (!saved.current) event.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  const blocker = useBlocker(() => dirty && !saved.current);
  const confirm = useConfirm();
  useEffect(() => {
    if (blocker.state !== 'blocked') return;
    void confirm({
      title: 'Quitter sans enregistrer ?',
      message: 'Vos modifications de la leçon seront perdues.',
      confirmLabel: 'Quitter',
    }).then((leave) => (leave ? blocker.proceed() : blocker.reset()));
  }, [blocker.state]);

  const save = useMutation({
    mutationFn: (body: unknown) =>
      lesson
        ? api<StudioLesson>(`/studio/lessons/${lesson.id}`, { method: 'PUT', body })
        : api<StudioLesson>(`/studio/modules/${moduleId}/lessons`, { method: 'POST', body }),
    onSuccess: async (lesson) => {
      saved.current = true;
      notify('Leçon enregistrée.');
      client.setQueryData(['studio', 'lesson', String(lesson.id)], lesson);
      await Promise.all([
        client.invalidateQueries({ queryKey: ['studio', 'course', courseId] }),
        invalidateContent(client),
      ]);
      await navigate(`/studio/${courseId}`);
    },
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const body = {
      ...values,
      durationMinutes: Number(values.durationMinutes),
      videoUrl: values.type === 'VIDEO' ? values.videoUrl.trim() : null,
      questions:
        values.type === 'QUIZ'
          ? questions.map(({ key: _, choices, ...q }) => ({
              ...q,
              choices: choices.map(({ key: __, ...c }) => c),
            }))
          : [],
    };
    const result = lessonSchema.safeParse(body);
    if (!result.success) {
      const next: Record<string, string> = {};
      for (const issue of result.error.issues) next[issue.path.join('.')] ??= issue.message;
      setErrors(next);
      return;
    }
    setErrors({});
    save.mutate(body);
  };
  const shown = { ...(save.error instanceof ApiError ? save.error.fields : {}), ...errors };

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      <fieldset>
        <legend className="mb-2 text-lg font-bold">Type de leçon</legend>
        <div className="grid grid-cols-3 gap-3">
          {LESSON_TYPES.map((type) => {
            const Icon = lessonIcons[type];
            return (
              <label
                key={type}
                className="card card-hover flex cursor-pointer flex-col items-center gap-2 border-2 p-4 font-bold has-checked:border-brand-500 has-checked:bg-brand-50 has-focus-visible:outline-2"
              >
                <input
                  type="radio"
                  name="lesson-type"
                  className="peer sr-only"
                  checked={values.type === type}
                  onChange={() => set({ type })}
                />
                <span className="flex size-12 items-center justify-center rounded-xl bg-brand-100 text-brand-600 transition-colors peer-checked:bg-brand-600 peer-checked:text-white">
                  <Icon className="size-6" aria-hidden />
                </span>
                {LESSON_TYPE_LABELS[type]}
              </label>
            );
          })}
        </div>
      </fieldset>

      <div className="card grid gap-4 p-5 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Field label="Titre" error={shown.title}>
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

        <Field label="Durée estimée (minutes)" error={shown.durationMinutes}>
          {(p) => (
            <input
              {...p}
              className="input"
              type="number"
              min={1}
              max={600}
              value={values.durationMinutes}
              onChange={(e) => set({ durationMinutes: e.target.value })}
            />
          )}
        </Field>
        {values.type === 'VIDEO' && (
          <div className="sm:col-span-2">
            <Field
              label="Adresse de la vidéo"
              error={shown.videoUrl}
              hint="Lien YouTube, Vimeo ou fichier vidéo (mp4, webm)."
            >
              {(p) => (
                <input
                  {...p}
                  className="input"
                  type="url"
                  value={values.videoUrl}
                  onChange={(e) => set({ videoUrl: e.target.value })}
                />
              )}
            </Field>
          </div>
        )}
        <div className="sm:col-span-2">
          <Field
            label={values.type === 'QUIZ' ? 'Consignes' : 'Contenu'}
            error={shown.content}
            hint="Format Markdown : les boutons mettent en forme la sélection."
          >
            {(p) => (
              <MarkdownEditor
                {...p}
                rows={values.type === 'READING' ? 18 : 6}
                value={values.content}
                onChange={(content) => set({ content })}
              />
            )}
          </Field>
        </div>
      </div>

      {values.type === 'QUIZ' && (
        <QuestionsEditor questions={questions} errors={shown} onChange={setQuestions} />
      )}

      {Object.keys(errors).length > 0 && <Alert>Corrigez les champs signalés.</Alert>}
      {save.isError && <Alert>{save.error.message}</Alert>}
      <div className="sticky bottom-0 z-10 -mx-4 flex gap-3 border-t border-line bg-white/90 px-4 py-3 backdrop-blur">
        <button type="submit" className="btn btn-primary" disabled={save.isPending}>
          Enregistrer la leçon
        </button>
        <Link to={`/studio/${courseId}`} className="btn btn-ghost">
          Annuler
        </Link>
      </div>
    </form>
  );
}

export function StudioLessonPage() {
  const { courseId = '', lessonId, moduleId } = useParams();
  useTitle(lessonId ? 'Modifier la leçon' : 'Nouvelle leçon');
  const query = useQuery({
    queryKey: ['studio', 'lesson', lessonId],
    queryFn: () => api<StudioLesson>(`/studio/lessons/${encodeURIComponent(lessonId!)}`),
    enabled: !!lessonId,
  });

  if (lessonId && query.isPending) return <Spinner />;
  if (lessonId && query.isError) return <ErrorState error={query.error} />;

  return (
    <div className="container-page max-w-6xl py-8">
      <Link
        to={`/studio/${courseId}`}
        className="inline-flex items-center gap-1 font-semibold text-brand-600 hover:underline"
      >
        <ArrowLeft className="size-4" aria-hidden /> Retour à la formation
      </Link>
      <h1 className="my-5 text-3xl font-bold">
        {lessonId ? 'Modifier la leçon' : 'Nouvelle leçon'}
      </h1>
      <LessonForm
        key={lessonId ?? moduleId}
        courseId={courseId}
        moduleId={moduleId}
        lesson={query.data}
      />
    </div>
  );
}
