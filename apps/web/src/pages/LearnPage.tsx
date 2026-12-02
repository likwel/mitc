import {
  LESSON_TYPE_LABELS,
  type EnrollmentState,
  type LearnOutline,
  type LessonContent,
  type QuizResult,
} from '@formeo/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  Check,
  CircleCheck,
  CirclePause,
  List,
  FileSpreadsheet,
  NotebookPen,
  Play,
  Video as VideoIcon,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router';
import { DownloadPdf } from '../components/DownloadPdf';
import { Logo } from '../components/Logo';
import { NotificationBell } from '../components/NotificationBell';
import { StudyClock } from '../components/StudyClock';
import { Markdown } from '../components/Markdown';
import { NotesPanel } from '../components/NotesPanel';
import { ChapterTimeAlert } from '../components/ChapterTimeAlert';
import { CloseInfoButton, OpenInfoTab } from '../components/CourseInfoToggle';
import { Confetti } from '../components/motion';
import { LearnerAccount } from '../components/LearnerAccount';
import { QuizForm } from '../components/QuizForm';
import { ownTimingPath, TimingButton } from '../components/TimingDetails';
import { useToast } from '../components/Toast';
import { Alert, ErrorState, ProgressRing, Spinner } from '../components/ui';
import { api, ApiError } from '../lib/api';
import { chapterEstimate, formatRange, schedule } from '../lib/chronology';
import { useCourseInfo } from '../lib/course-info';
import { embedUrl, formatAr, formatDuration, formatSpent, formatWorked } from '../lib/format';
import { useTitle } from '../lib/hooks';
import { savePosition } from '../lib/position';
import { useStudySession } from '../lib/study';
import { lessonIcons } from './CoursePage';

function Video({ url, title }: { url: string; title: string }) {
  const embed = embedUrl(url);
  const frame = 'aspect-video w-full rounded-2xl bg-black shadow-lift';
  return embed ? (
    <iframe
      src={embed}
      title={title}
      className={frame}
      allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen"
      referrerPolicy="strict-origin-when-cross-origin"
      allowFullScreen
    />
  ) : (
    <video src={url} controls preload="metadata" className={frame}>
      Votre navigateur ne peut pas lire cette vidéo.
    </video>
  );
}

function Lesson({
  outline,
  lessonId,
  nextId,
  previousId,
}: {
  outline: LearnOutline;
  lessonId: number;
  previousId?: number;
  nextId?: number;
}) {
  const { slug } = outline.course;
  const base = `/learn/${slug}/lessons/${lessonId}`;
  const client = useQueryClient();
  const navigate = useNavigate();
  const notify = useToast();
  const query = useQuery({
    queryKey: ['lesson', slug, lessonId],
    queryFn: () => api<LessonContent>(base),
  });
  useTitle(query.data?.title);

  const refresh = (_state: EnrollmentState) =>
    Promise.all(
      [['learn', slug], ['lesson', slug, lessonId], ['enrollments'], ['course', slug]].map(
        (queryKey) => client.invalidateQueries({ queryKey }),
      ),
    );
  const complete = useMutation({
    mutationFn: () => api<EnrollmentState>(`${base}/complete`, { method: 'POST' }),
    onSuccess: async (state) => {
      await refresh(state);
      // Une seule action pour valider et passer à la suite.
      // Dernière leçon manquante : on reste là, la fenêtre de félicitations s'ouvre.
      const justFinished = !outline.state.completedAt && !!state.completedAt;
      if (nextId && !justFinished) {
        notify('Leçon terminée, bravo\u00a0!');
        await navigate(`/apprendre/${slug}/${nextId}`);
      }
    },
  });
  const quiz = useMutation({
    mutationFn: (answers: Record<string, number>) =>
      api<QuizResult>(`${base}/quiz`, { method: 'POST', body: { answers } }),
    onSuccess: (result) => refresh(result.state),
  });

  if (query.isPending) return <Spinner />;
  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  const lesson = query.data;
  const canComplete = !lesson.completed && lesson.type !== 'QUIZ';
  // Fin du programme atteinte alors que des leçons ont été passées : on y ramène.
  const { nextLessonId, completedAt, certificateCode } = outline.state;
  const missed =
    !nextId && lesson.completed && !completedAt && nextLessonId !== lessonId ? nextLessonId : null;

  return (
    <article className="flex min-h-full animate-fade-up flex-col">
      <div className="mx-auto w-full max-w-3xl flex-1 space-y-6 px-4 py-8 sm:px-6">
        <header>
          <p className="chip">
            {LESSON_TYPE_LABELS[lesson.type]} · {formatDuration(lesson.durationMinutes)}
          </p>
          <h1 className="mt-3 text-3xl font-extrabold sm:text-4xl">{lesson.title}</h1>
        </header>

        {lesson.type === 'VIDEO' && lesson.videoUrl && (
          <Video url={lesson.videoUrl} title={lesson.title} />
        )}
        {lesson.content && <Markdown>{lesson.content}</Markdown>}

        {lesson.type === 'QUIZ' && (
          <QuizForm
            questions={lesson.questions}
            bestScore={lesson.bestScore}
            result={quiz.data}
            pending={quiz.isPending}
            error={quiz.error?.message}
            onSubmit={(answers) => quiz.mutate(answers)}
            onRetry={() => quiz.reset()}
          />
        )}

        {complete.isError && <Alert>{complete.error.message}</Alert>}

        {completedAt && (
          <div className="flex animate-pop flex-wrap items-center gap-4 rounded-2xl border border-amber-300 bg-linear-to-r from-amber-50 to-white p-5">
            <Award className="size-10 text-amber-600" aria-hidden />
            <p className="flex-1 font-bold">
              Félicitations, vous avez terminé cette formation !
              {outline.state.finalSeconds !== null && (
                <span className="block text-sm font-normal text-muted">
                  Temps total final : {formatSpent(outline.state.finalSeconds)}
                </span>
              )}
            </p>
            <DownloadPdf slug={slug} />
            {certificateCode && (
              <Link to={`/certificats/${certificateCode}`} className="btn btn-primary">
                Voir mon certificat
              </Link>
            )}
          </div>
        )}
      </div>

      <footer className="sticky bottom-0 border-t border-line bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          {previousId ? (
            <Link to={`/apprendre/${slug}/${previousId}`} className="btn btn-ghost !px-3">
              <ArrowLeft className="size-4" aria-hidden />
              <span className="max-sm:sr-only">Précédent</span>
            </Link>
          ) : (
            <span />
          )}
          <div className="flex items-center gap-3">
            {missed && (
              <Link to={`/apprendre/${slug}/${missed}`} className="btn btn-primary order-last">
                Terminer les leçons restantes
              </Link>
            )}
            {lesson.completed && (
              <span className="inline-flex animate-pop items-center gap-2 font-semibold text-emerald-700">
                <CircleCheck className="size-5" aria-hidden />
                <span className="max-sm:sr-only">Leçon terminée</span>
              </span>
            )}
            {canComplete && nextId && (
              <Link to={`/apprendre/${slug}/${nextId}`} className="btn btn-ghost max-sm:hidden">
                Passer
              </Link>
            )}
            {canComplete ? (
              <button
                type="button"
                className="btn btn-primary"
                disabled={complete.isPending}
                onClick={() => complete.mutate()}
              >
                <Check className="size-5" aria-hidden />
                {nextId ? 'Terminer et continuer' : 'Terminer la leçon'}
              </button>
            ) : (
              nextId && (
                <Link
                  to={`/apprendre/${slug}/${nextId}`}
                  className={`btn group ${lesson.completed ? 'btn-primary' : 'btn-secondary'}`}
                >
                  Suivant
                  <ArrowRight
                    className="size-4 transition-transform group-hover:translate-x-1"
                    aria-hidden
                  />
                </Link>
              )
            )}
          </div>
        </div>
      </footer>
    </article>
  );
}

function Celebration({
  code,
  slug,
  seconds,
  lateAr,
  onClose,
}: {
  code: string | null;
  slug: string;
  /** Temps total final de la formation. */
  seconds: number | null;
  /** Montant à payer au formateur. */
  lateAr: number | null;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);
  return (
    <dialog
      ref={dialog}
      aria-labelledby="celebration-title"
      onClose={onClose}
      className="m-auto w-[min(28rem,calc(100%-2rem))] overflow-visible rounded-3xl p-0 text-ink shadow-lift backdrop:bg-brand-950/70 backdrop:backdrop-blur-sm"
    >
      {/* Dans la fenêtre modale : elle seule passe au-dessus du reste. */}
      <Confetti />
      <div className="animate-pop p-8 text-center">
        <span className="mx-auto flex size-24 animate-float items-center justify-center rounded-full bg-linear-to-br from-amber-100 to-amber-200">
          <Award className="size-12 text-amber-600" aria-hidden />
        </span>
        <h2 id="celebration-title" className="mt-5 text-3xl font-extrabold">
          Bravo, formation terminée !
        </h2>
        <p className="mt-2 text-muted">
          {code ? 'Votre certificat de réussite est prêt.' : 'Toutes les leçons sont validées.'}
        </p>
        {seconds !== null && (
          <p className="mt-3 font-bold">Temps total final : {formatSpent(seconds)}</p>
        )}
        {lateAr !== null && <p className="font-bold">À payer au formateur : {formatAr(lateAr)}</p>}
        <div className="mt-6 grid gap-2">
          {code && (
            <Link to={`/certificats/${code}`} className="btn btn-primary btn-lg">
              Voir mon certificat
            </Link>
          )}
          <DownloadPdf slug={slug} label="Télécharger la formation en PDF" />
          <button type="button" className="btn btn-ghost" onClick={() => dialog.current?.close()}>
            Rester sur la leçon
          </button>
        </div>
      </div>
    </dialog>
  );
}

export function LearnPage() {
  const { slug = '', lessonId } = useParams();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const [celebrate, setCelebrate] = useState(false);
  const [notes, setNotes] = useState(false);
  const info = useCourseInfo();
  useEffect(() => {
    setMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [lessonId]);

  const [params] = useSearchParams();
  const askedCall = params.get('visio') === '1';

  const query = useQuery({
    queryKey: ['learn', slug],
    queryFn: () => api<LearnOutline>(`/learn/${encodeURIComponent(slug)}`),
    // Le montant facturé avance avec le temps passé.
    refetchInterval: 30_000,
  });
  const outline = query.data;
  const lessons = outline?.modules.flatMap((module) => module.lessons) ?? [];
  const index = lessons.findIndex((lesson) => String(lesson.id) === lessonId);
  const current = lessons[index];
  const previousId = lessons[index - 1]?.id;
  const nextId = index >= 0 ? lessons[index + 1]?.id : undefined;

  // La séance est chronométrée tant que le lecteur est ouvert sur une formation suivie.
  const session = useStudySession(slug, !!outline, current?.id);
  const chapter = outline?.modules.find((m) => m.lessons.some((l) => l.id === current?.id));
  // La salle de cours reprendra à la leçon ouverte ici.
  const enrollmentId = outline?.enrollmentId;
  const openedId = current?.id;
  useEffect(() => {
    if (enrollmentId && openedId) void savePosition(enrollmentId, openedId);
  }, [enrollmentId, openedId]);

  // Fête uniquement quand la formation est terminée pendant la visite.
  const completedAt = outline?.state.completedAt;
  const before = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    if (completedAt === undefined) return;
    if (before.current === null && completedAt) setCelebrate(true);
    before.current = completedAt;
  }, [completedAt]);

  // Flèches ← → : leçon précédente ou suivante, hors champs de saisie et lecteur vidéo.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if (target.closest('input, textarea, select, video, pre, dialog')) return;
      const id =
        event.key === 'ArrowLeft' ? previousId : event.key === 'ArrowRight' ? nextId : undefined;
      if (id) void navigate(`/apprendre/${slug}/${id}`);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [navigate, slug, previousId, nextId]);

  if (query.isPending) return <Spinner />;
  // Pas encore inscrit : la page de la formation permet de le faire.
  if (query.error instanceof ApiError && query.error.status === 403) {
    return <Navigate to={`/formations/${slug}`} replace />;
  }
  if (query.isError || !outline) {
    return (
      <ErrorState
        error={query.error ?? new Error('Formation indisponible.')}
        onRetry={() => void query.refetch()}
      />
    );
  }
  // Invitation à la visio : direction la salle de cours.
  if (askedCall) return <Navigate to={`/visio/${outline.enrollmentId}`} replace />;
  if (!lessonId && outline.state.nextLessonId) {
    return <Navigate to={`/apprendre/${slug}/${outline.state.nextLessonId}`} replace />;
  }

  const timeline = schedule({
    modules: outline.modules,
    sessionCount: 0,
    durationMinutes: 0,
  });

  return (
    <div className="flex min-h-dvh flex-col bg-white">
      <header className="sticky top-0 z-30 flex h-16 items-center gap-1.5 border-b border-line bg-white px-3 sm:gap-4 sm:px-4">
        <Logo className="max-sm:hidden" />
        <Link
          to={`/formations/${slug}`}
          className="min-w-0 flex-1 truncate font-bold hover:text-brand-600 sm:border-l sm:border-line sm:pl-4"
        >
          {outline.course.title}
        </Link>
        <StudyClock session={session} />
        <Link
          to={`/visio/${outline.enrollmentId}${current ? `?lecon=${current.id}` : ''}`}
          className="btn btn-secondary btn-sm shrink-0 max-md:!px-2.5"
        >
          <VideoIcon className="size-4" aria-hidden />
          <span className="max-md:sr-only">Salle de cours en visio</span>
        </Link>
        <NotificationBell />
        <ProgressRing
          percent={outline.state.percent}
          label="Progression"
          className="size-12 text-xs max-sm:!hidden"
        />
        <button
          type="button"
          className="icon-btn lg:hidden"
          aria-label="Programme"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen(!menuOpen)}
        >
          <List aria-hidden />
        </button>
        <Link
          to="/mes-formations"
          className="icon-btn"
          aria-label="Quitter le lecteur"
          title="Quitter le lecteur"
        >
          <X aria-hidden />
        </Link>
      </header>

      <div className="flex flex-1">
        {menuOpen && (
          <div
            aria-hidden
            className="fixed inset-0 top-16 z-20 animate-fade-in bg-brand-950/50 lg:hidden"
            onClick={() => setMenuOpen(false)}
          />
        )}
        <nav
          aria-label="Programme"
          className={`fixed top-16 bottom-0 left-0 z-20 w-[min(20rem,85vw)] overflow-y-auto border-r border-line bg-surface transition-[translate,visibility] duration-300 ease-out-soft lg:visible lg:sticky lg:h-[calc(100dvh-4rem)] lg:w-84 lg:shrink-0 lg:translate-x-0 ${menuOpen ? 'visible translate-x-0' : 'invisible -translate-x-full'}`}
        >
          <div className="flex flex-wrap items-center gap-x-1 border-b border-line px-4 py-2">
            <button
              type="button"
              className="btn btn-ghost btn-sm -ml-3"
              onClick={() => {
                setMenuOpen(false);
                setNotes(true);
              }}
            >
              <NotebookPen className="size-4" aria-hidden /> Mes notes
            </button>
            {outline.files.map((file) => (
              <a
                key={file.name}
                href={`/api/courses/${encodeURIComponent(slug)}/files/${encodeURIComponent(file.name)}`}
                download
                title={file.description}
                className="btn btn-ghost btn-sm"
              >
                <FileSpreadsheet className="size-4" aria-hidden /> {file.title}
              </a>
            ))}
          </div>
          {outline.modules.map((module, i) => {
            const done = module.lessons.filter((l) => l.completed).length;
            return (
              <div key={module.id} className="border-b border-line py-3">
                <div className="flex items-baseline justify-between gap-2 px-4 py-1">
                  <h2 className="font-bold">
                    {i + 1}. {module.title}
                  </h2>
                  <span
                    className={`shrink-0 text-sm font-semibold ${done === module.lessons.length ? 'text-emerald-700' : 'text-muted'}`}
                  >
                    {done}/{module.lessons.length}
                  </span>
                </div>
                <p className="px-4 pb-1 text-sm text-brand-600 tabular-nums">
                  {formatRange(timeline[i]!)}
                </p>
                {session.chapterSeconds(module.id) > 0 && (
                  <p className="px-4 pb-1 text-sm text-muted">
                    Temps passé : {formatWorked(session.chapterSeconds(module.id))} sur{' '}
                    {formatDuration(chapterEstimate(module).minutes)} estimées
                  </p>
                )}
                <ul className="px-2">
                  {module.lessons.map((lesson) => {
                    const Icon = lesson.completed ? Check : lessonIcons[lesson.type];
                    const active = lesson.id === current?.id;
                    return (
                      <li key={lesson.id}>
                        <Link
                          to={`/apprendre/${slug}/${lesson.id}`}
                          aria-current={active ? 'page' : undefined}
                          className={`flex items-center gap-3 rounded-xl px-2.5 py-2.5 transition-all duration-200 ${active ? 'bg-white shadow-card ring-1 ring-brand-300' : 'hover:translate-x-1 hover:bg-white'}`}
                        >
                          <span
                            className={`flex size-9 shrink-0 items-center justify-center rounded-full transition-colors ${lesson.completed ? 'bg-emerald-500 text-white' : active ? 'bg-brand-600 text-white' : 'bg-brand-100 text-brand-600'}`}
                          >
                            <Icon
                              className="size-4.5"
                              strokeWidth={lesson.completed ? 3 : 2}
                              aria-hidden
                            />
                          </span>
                          <span className="min-w-0">
                            <span className={`block leading-snug ${active ? 'font-bold' : ''}`}>
                              {lesson.title}
                            </span>
                            <span className="text-sm text-muted">
                              {LESSON_TYPE_LABELS[lesson.type]} ·{' '}
                              {formatDuration(lesson.durationMinutes)}
                              {lesson.completed && <span className="sr-only"> · terminée</span>}
                            </span>
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </nav>

        <main className="min-w-0 flex-1">
          {session.paused && (
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-amber-300 bg-amber-50 px-4 py-2 sm:px-6">
              <p className="flex items-center gap-2 font-semibold text-amber-900">
                <CirclePause className="size-5 shrink-0" aria-hidden />
                Formation en pause : le temps n’est pas compté.
              </p>
              <button type="button" className="btn btn-primary btn-sm" onClick={session.resume}>
                <Play className="size-4 fill-current" aria-hidden /> Reprendre
              </button>
            </div>
          )}
          {info.open ? (
            // Le temps et le montant dû, téléphone compris, jusqu'à ce qu'on les ferme.
            <div className="sticky top-16 z-10 flex items-center justify-between gap-x-2 border-b border-line bg-brand-50 px-4 py-1 sm:px-6">
              <LearnerAccount
                layout="bar"
                billing={outline.billing}
                seconds={session.totalSeconds}
                finalSeconds={outline.state.finalSeconds}
              />
              <div className="-mr-2 flex shrink-0 items-center sm:-mr-3">
                <TimingButton
                  path={ownTimingPath(slug)}
                  title={outline.course.title}
                  className="btn btn-ghost btn-sm max-sm:!px-2"
                  compact
                />
                <CloseInfoButton info={info} />
              </div>
            </div>
          ) : (
            <div className="sticky top-16 z-10 h-0">
              <OpenInfoTab info={info} />
            </div>
          )}
          {current ? (
            <Lesson
              key={current.id}
              outline={outline}
              lessonId={current.id}
              previousId={previousId}
              nextId={nextId}
            />
          ) : (
            <ErrorState
              error={
                new Error(
                  lessons.length
                    ? 'Leçon introuvable.'
                    : 'Cette formation n’a pas encore de leçon.',
                )
              }
            />
          )}
        </main>
      </div>

      {notes && <NotesPanel slug={slug} onClose={() => setNotes(false)} />}

      {celebrate && (
        <Celebration
          code={outline.state.certificateCode}
          slug={slug}
          seconds={outline.state.finalSeconds}
          lateAr={outline.billing.lateAr}
          onClose={() => setCelebrate(false)}
        />
      )}

      <ChapterTimeAlert
        enrollmentId={outline.enrollmentId}
        chapter={chapter && chapterEstimate(chapter)}
        seconds={chapter ? session.chapterSeconds(chapter.id) : 0}
        onQuit={() => void navigate(`/formations/${slug}`)}
      />
    </div>
  );
}
