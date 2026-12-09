import {
  BOARD_ERRORS,
  LESSON_TYPE_LABELS,
  QUIZ_PASS_SCORE,
  type BoardOp,
  type CallInfo,
  type ClassroomLesson,
  type ClassroomOutline,
  type EnrollmentState,
  type WorkPosition,
} from '@formeo/shared';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlarmClock,
  Award,
  ChevronLeft,
  ChevronRight,
  CircleQuestionMark,
  LogOut,
  NotebookPen,
  PenLine,
  SquarePen,
  Video,
  VideoOff,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { CallChat } from '../components/CallChat';
import { useCall } from '../components/CallHost';
import { CallPanel, companions } from '../components/CallRoom';
import { useConfirm } from '../components/ConfirmDialog';
import { ChapterTimeAlert } from '../components/ChapterTimeAlert';
import { ClassroomBar } from '../components/ClassroomBar';
import { LessonFooter } from '../components/LessonFooter';
import { Logo } from '../components/Logo';
import { NotesPanel } from '../components/NotesPanel';
import { NotificationBell } from '../components/NotificationBell';
import { ProfileButton } from '../components/Profile';
import { CloseInfoButton, OpenInfoTab } from '../components/CourseInfoToggle';
import { LearnerAccount } from '../components/LearnerAccount';
import { QuizForm } from '../components/QuizForm';
import { SearchSelect } from '../components/SearchSelect';
import { SharedReader, type Sharing } from '../components/SharedReader';
import { StudyClock } from '../components/StudyClock';
import { useToast } from '../components/Toast';
import { ErrorState, SegmentedTabs, Spinner } from '../components/ui';
import { Whiteboard } from '../components/Whiteboard';
import { api } from '../lib/api';
import { chapterEstimate } from '../lib/chronology';
import { useClassroomQuiz } from '../lib/classroom-quiz';
import { useCourseInfo } from '../lib/course-info';
import { formatClock, formatDuration } from '../lib/format';
import { useTitle } from '../lib/hooks';
import { useLocalBoard } from '../lib/local-board';
import { useSeenAlerts } from '../lib/notifications';
import { usePositionSaver } from '../lib/position';
import { useLearnerClock, useStudySession } from '../lib/study';

type Layout = 'lesson' | 'split' | 'video';

const layouts: { value: Layout; label: string }[] = [
  { value: 'lesson', label: 'Leçon' },
  { value: 'split', label: 'Les deux' },
  { value: 'video', label: 'Visio' },
];

/** Place de la visio sur grand écran ; masquée, le son continue. */
const videoColumn: Record<Layout, string> = {
  lesson: 'hidden',
  split: 'lg:w-96',
  video: 'lg:w-1/2',
};

/** Salle de cours : visioconférence et lecture de la leçon, la même sur les deux écrans. */
function Classroom({
  info,
  outline,
  resume,
}: {
  info: CallInfo;
  outline: ClassroomOutline;
  resume: WorkPosition['position'];
}) {
  const { modules } = outline;
  const client = useQueryClient();
  const navigate = useNavigate();
  const notify = useToast();
  const lessons = modules.flatMap((module) => module.lessons);
  const [params, setParams] = useSearchParams();
  /** Ouverture : la leçon demandée par le lien, sinon le dernier endroit travaillé. */
  const [start] = useState(() => {
    const known = (id: number | undefined) => lessons.some((l) => l.id === id);
    const asked = Number(params.get('lecon'));
    if (known(asked)) {
      return { lessonId: asked, ratio: resume?.lessonId === asked ? resume.ratio : 0 };
    }
    return known(resume?.lessonId) ? resume! : { lessonId: lessons[0]?.id ?? 0, ratio: 0 };
  });
  // La demande ne vaut qu'une fois : un rechargement reprend là où l'on en est alors.
  useEffect(() => {
    if (!params.has('lecon')) return;
    setParams(
      (current) => {
        current.delete('lecon');
        return current;
      },
      { replace: true },
    );
  }, [params, setParams]);
  const [ownLesson, setOwnLesson] = useState(start.lessonId);
  const savePosition = usePositionSaver(info.enrollmentId);
  const [layout, setLayout] = useState<Layout>('split');
  /** Bandeaux d'information au-dessus de la page ; « info » désigne déjà l'appel. */
  const details = useCourseInfo('live');
  const [sections, setSections] = useState<string[]>([]);
  const [jump, setJump] = useState<{ index: number; nonce: number } | null>(null);
  const call = useCall(info);
  const { room, me } = call;
  const connected = call.state?.status === 'connected';
  /** Faux seulement en groupe, sans la main : la page se regarde. */
  const control = !room || !!me?.control;
  const lessonId = ownLesson;
  const others = room?.participants.filter((p) => p.userId !== room.self) ?? [];
  const learner = info.role === 'LEARNER';
  // L'apprenant reste « en séance » pendant la visio ; le formateur voit le même chronomètre.
  // Quitter la salle ou raccrocher met la formation en pause sur toutes les pages.
  const session = useStudySession(info.courseSlug, learner, lessonId, { pauseOnLeave: true });
  useSeenAlerts(info.enrollmentId);
  const watched = useLearnerClock(info.enrollmentId, !learner, call.state?.study);
  const clock = learner ? session : watched;
  // Revenu dans la salle alors que l'appel continue : le temps reprend, comme en rejoignant.
  const returning = useRef(call.live);
  useEffect(() => {
    if (learner && returning.current) session.resume();
  }, []);
  // Le chapitre chronométré est celui de l'apprenant.
  const chapterIndex = modules.findIndex((m) => m.id === clock.moduleId);
  const chapter = chapterIndex >= 0 ? chapterEstimate(modules[chapterIndex]!) : undefined;
  const spent = chapter ? clock.chapterSeconds(chapter.id) : 0;
  const overtime = !!chapter && spent >= chapter.minutes * 60;
  const test = useClassroomQuiz(info, call, lessonId);

  // Un apprenant a terminé une leçon : le programme est relu.
  const progress = call.state?.progress;
  useEffect(() => {
    if (progress)
      void client.invalidateQueries({ queryKey: ['classroom', String(info.enrollmentId)] });
  }, [progress, client, info.enrollmentId]);

  // Le formateur a corrigé une leçon : elle est relue.
  const corrected = call.state?.content;
  useEffect(() => {
    if (!corrected) return;
    for (const key of ['classroom', 'classroom-lesson']) {
      void client.invalidateQueries({ queryKey: [key] });
    }
  }, [corrected, client]);

  const [notes, setNotes] = useState(false);
  // Hors de la salle, l'ardoise reste sur cet appareil.
  const own = useLocalBoard(info.enrollmentId);
  const board = room ? call.state!.board : own.board;
  const changeBoard = (op: BoardOp) => {
    if (room) return call.session.current?.board(op);
    const refused = own.apply(op);
    if (refused) notify(BOARD_ERRORS[refused], 'info');
  };
  const refused = call.state?.boardProblem;
  useEffect(() => {
    if (refused) notify(refused.message, 'info');
  }, [refused, notify]);

  // La leçon de la page partagée s'affiche chez tout le monde.
  const view = room ? (call.state?.view ?? null) : null;
  /** Leçon que je viens de choisir, en attente du retour du serveur. */
  const chosen = useRef<number | null>(null);
  useEffect(() => {
    if (!view || !lessons.some((l) => l.id === view.lessonId)) return;
    if (view.from === room!.self && chosen.current !== null) {
      // Un retour parti avant mon choix ne doit pas me ramener en arrière.
      if (view.lessonId !== chosen.current) return;
      chosen.current = null;
    }
    setOwnLesson(view.lessonId);
  }, [view?.seq]);
  useEffect(() => setJump(null), [lessonId]);

  const query = useQuery({
    queryKey: ['classroom-lesson', info.enrollmentId, lessonId],
    queryFn: () => api<ClassroomLesson>(`/calls/${info.enrollmentId}/lessons/${lessonId}`),
    placeholderData: keepPreviousData,
    enabled: !!lessonId,
  });
  const index = lessons.findIndex((l) => l.id === lessonId);
  /** Apprenant sans la main : choisir une leçon la propose au formateur. */
  const proposes = !control && learner;
  const open = (id: number) => {
    if (proposes) {
      if (id === lessonId) return;
      call.session.current
        ?.requestControl(id)
        .catch((error: Error) => notify(error.message, 'info'));
      return;
    }
    if (!control) return;
    setOwnLesson(id);
    if (!room) return;
    chosen.current = id;
    void call.session.current?.share({ lessonId: id, top: 0, codeTabs: [] });
  };
  const lesson = query.data;
  const shown = lesson?.id === lessonId;
  const quizShown = shown && !!lesson?.questions.length;
  const score = test.quiz.result;
  const answered = lesson?.questions.filter((q) => test.quiz.answers[q.id] !== undefined).length;

  const current = lessons[index];
  const next = lessons[index + 1];
  const complete = useMutation({
    mutationFn: (id: number) =>
      api<EnrollmentState>(`/calls/${info.enrollmentId}/lessons/${id}/complete`, {
        method: 'POST',
      }),
    onSuccess: async () => {
      await Promise.all(
        ['classroom', 'learn', 'lesson', 'enrollments', 'course'].map((key) =>
          client.invalidateQueries({ queryKey: [key] }),
        ),
      );
    },
  });
  const confirm = useConfirm();
  /** Valide la leçon, puis emmène tout le monde à la suivante. */
  const finish = async () => {
    if (!current) return;
    // Le formateur valide aussi pour les autres apprenants présents, déjà faite ici ou non.
    if (current.type !== 'QUIZ' && (!learner || !current.completed)) {
      const last = !current.completed && lessons.every((l) => l.completed || l.id === current.id);
      if (!learner && last) {
        const sure = await confirm({
          title: 'Terminer la formation ?',
          message: `C’est la dernière leçon de ${info.peerName} : le temps facturé sera figé et la formation terminée.`,
          confirmLabel: 'Terminer',
          tone: 'send',
        });
        if (!sure) return;
      }
      const state = await complete.mutateAsync(current.id).catch(() => null);
      if (!state) return;
      if (state.completedAt && !outline.completedAt) {
        notify(
          learner
            ? 'Formation terminée, bravo\u00a0!'
            : `Formation terminée pour ${info.peerName}.`,
        );
      }
    }
    if (next) open(next.id);
  };

  const sharing: Sharing | null =
    room && me
      ? {
          view: call.state!.view,
          self: room.self,
          control: me.control,
          // Salle sans page partagée : le formateur montre la sienne en arrivant.
          lead: !call.state!.view && info.role === 'INSTRUCTOR',
          frame: call.state!.frame,
          cursors: room.participants
            .filter((p) => p.userId !== room.self && p.control)
            .flatMap((p) => {
              const cursor = call.state!.cursors[p.userId];
              return cursor ? [{ ...cursor, userId: p.userId, name: p.name }] : [];
            }),
          onView: (position) => {
            // Ne rien transmettre tant que la bonne leçon n'est pas affichée.
            if (shown) void call.session.current?.share({ lessonId, ...position });
          },
          onCursor: (cursor) => void call.session.current?.cursor(cursor),
          onFrame: (height) => void call.session.current?.frame(height),
        }
      : null;

  return (
    <div data-classroom className="flex h-dvh flex-col bg-surface">
      <header className="flex h-16 shrink-0 items-center gap-2 border-b border-line bg-white px-3 sm:gap-3 sm:px-4">
        <Logo className="max-xl:hidden" />
        <div className="min-w-0 flex-1 xl:border-l xl:border-line xl:pl-4">
          <h1 className="truncate leading-tight font-bold">
            <span className="max-md:sr-only">Salle de cours · </span>
            {info.courseTitle}
          </h1>
          <p className="flex items-center gap-1.5 text-sm text-muted">
            <span
              aria-hidden
              className={`size-2 shrink-0 rounded-full ${connected ? 'bg-emerald-500' : call.live ? 'bg-amber-500' : 'bg-slate-300'}`}
            />
            {others.length > 1 ? (
              <span className="truncate">Avec {companions(call, info.peerName)}</span>
            ) : (
              // Un bouton ne se coupe pas au milieu d'une phrase : le nom seul est abrégé.
              <span className="flex min-w-0 items-center gap-1">
                Avec
                <ProfileButton
                  userId={others[0]?.userId ?? info.peerId}
                  name={companions(call, info.peerName)}
                  newTab
                  className="min-w-0 truncate font-semibold hover:underline"
                >
                  {companions(call, info.peerName)}
                </ProfileButton>
              </span>
            )}
          </p>
        </div>
        <SegmentedTabs
          label="Disposition"
          value={layout}
          options={layouts}
          onChange={setLayout}
          className="shrink-0 max-lg:hidden"
        />
        <button
          type="button"
          className="icon-btn lg:hidden"
          aria-label={layout === 'lesson' ? 'Afficher la visio' : 'Masquer la visio'}
          onClick={() => setLayout(layout === 'lesson' ? 'split' : 'lesson')}
        >
          {layout === 'lesson' ? <Video aria-hidden /> : <VideoOff aria-hidden />}
        </button>
        <StudyClock session={clock} learnerName={learner ? undefined : info.peerName} />
        <div className="max-sm:hidden">
          <NotificationBell />
        </div>
        <Link
          to={learner ? `/apprendre/${info.courseSlug}/${lessonId}` : '/studio/apprenants'}
          className="btn btn-secondary btn-sm shrink-0 max-md:!px-2.5"
          aria-label="Quitter la salle de cours"
          title="Quitter la salle de cours"
        >
          <LogOut className="size-4" aria-hidden />
          <span className="max-md:hidden">Quitter</span>
        </Link>
      </header>

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <aside
          aria-label="Visioconférence"
          className={`shrink-0 border-line bg-white max-lg:border-b lg:order-last lg:overflow-y-auto lg:border-l ${videoColumn[layout]}`}
        >
          <CallPanel
            info={info}
            call={call}
            onJoin={learner ? session.resume : undefined}
            onHangUp={learner ? session.pause : undefined}
          />
        </aside>

        <main className="flex min-h-0 min-w-0 flex-1 flex-col">
          <div className="flex flex-wrap items-center gap-2 border-b border-line bg-white px-3 py-2">
            <button
              type="button"
              className="icon-btn"
              aria-label="Leçon précédente"
              disabled={(!control && !proposes) || index <= 0}
              onClick={() => open(lessons[index - 1]!.id)}
            >
              <ChevronLeft aria-hidden />
            </button>
            <SearchSelect
              className="!w-auto flex-1 !py-1.5"
              aria-label="Leçon affichée"
              disabled={!control && !proposes}
              value={String(lessonId)}
              options={modules.flatMap((module, i) =>
                module.lessons.map((l) => ({
                  value: String(l.id),
                  label: l.completed ? `✓ ${l.title}` : l.title,
                  group: `${i + 1}. ${module.title}`,
                })),
              )}
              onChange={(value) => open(Number(value))}
            />
            <button
              type="button"
              className="icon-btn"
              aria-label="Leçon suivante"
              disabled={(!control && !proposes) || index < 0 || index >= lessons.length - 1}
              onClick={() => open(lessons[index + 1]!.id)}
            >
              <ChevronRight aria-hidden />
            </button>
            <span className="text-sm font-bold whitespace-nowrap text-muted tabular-nums max-sm:hidden">
              {index + 1} / {lessons.length}
              <span className="max-xl:hidden">
                {index >= 0 && ` · ${LESSON_TYPE_LABELS[lessons[index]!.type]}`}
              </span>
            </span>
            {control && shown && sections.length > 1 && (
              <SearchSelect
                className="!w-56 !py-1.5 max-md:hidden"
                aria-label="Aller à une section"
                placeholder="Aller à une section…"
                value=""
                options={sections.map((title, i) => ({ value: String(i), label: title }))}
                onChange={(value) => setJump({ index: Number(value), nonce: Date.now() })}
              />
            )}
            <button
              type="button"
              className={`icon-btn ${board.open ? '!bg-brand-600 !text-white' : ''}`}
              aria-label="Ardoise"
              title={control ? 'Ardoise : écrire à la main' : 'Levez la main pour ouvrir l’ardoise'}
              aria-pressed={board.open}
              disabled={!control}
              onClick={() => changeBoard({ type: 'open', open: !board.open })}
            >
              <PenLine aria-hidden />
            </button>
            <button
              type="button"
              className={`icon-btn ${notes ? '!bg-brand-600 !text-white' : ''}`}
              aria-label="Mes notes"
              title="Mes notes"
              aria-pressed={notes}
              onClick={() => setNotes(!notes)}
            >
              <NotebookPen aria-hidden />
            </button>
            {!learner && current && (
              <a
                href={`/studio/${info.courseId}/lecons/${lessonId}`}
                // Un nouvel onglet : l'appel continue ici.
                target="_blank"
                rel="noreferrer"
                className="icon-btn max-sm:!hidden"
                aria-label="Modifier la leçon (nouvel onglet)"
                title="Modifier la leçon (nouvel onglet)"
              >
                <SquarePen aria-hidden />
              </a>
            )}
          </div>

          <ClassroomBar call={call} peerName={info.peerName} quiet={!details.open} />

          {details.open && (
            <div
              className={`flex items-start gap-2 border-b py-1 pr-2 pl-4 text-sm ${overtime ? 'border-amber-200 bg-amber-50' : 'border-line bg-white'}`}
            >
              <div className="flex min-h-8 min-w-0 flex-1 flex-wrap items-center justify-between gap-x-4 gap-y-1">
                {chapter && (
                  <p aria-label="Temps du chapitre" className="flex items-center gap-2">
                    <AlarmClock
                      className={`size-4 shrink-0 ${overtime ? 'text-amber-700' : 'text-brand-600'}`}
                      aria-hidden
                    />
                    {/* Sur téléphone, une seule ligne : la leçon garde sa place. */}
                    <span>
                      Chapitre {chapterIndex + 1} :{' '}
                      <strong className="font-mono tabular-nums">{formatClock(spent)}</strong>{' '}
                      <span className="max-sm:hidden">sur </span>
                      <span className="sm:hidden">/ </span>
                      {formatDuration(chapter.minutes)}
                      <span className="max-sm:sr-only">
                        {' '}
                        estimées
                        {overtime && <strong className="text-amber-800"> · temps atteint</strong>}
                      </span>
                    </span>
                  </p>
                )}
                {outline.completedAt && (
                  <p className="flex items-center gap-2 font-semibold text-emerald-700">
                    <Award className="size-4 shrink-0" aria-hidden />
                    Formation terminée
                    {outline.certificateCode && (
                      <Link to={`/certificats/${outline.certificateCode}`} className="underline">
                        Voir mon certificat
                      </Link>
                    )}
                  </p>
                )}
                {/* Les deux participants voient le même temps et le même montant. */}
                <LearnerAccount
                  layout="bar"
                  billing={outline.billing}
                  seconds={clock.totalSeconds}
                />
              </div>
              <CloseInfoButton info={details} />
            </div>
          )}

          {details.open && quizShown && (
            <p
              aria-label="Suivi du test"
              className="flex items-center gap-2 border-b border-line bg-white px-4 py-2 text-sm"
            >
              <CircleQuestionMark className="size-4 shrink-0 text-brand-600" aria-hidden />
              <span>
                {score ? (
                  <strong className={score.passed ? 'text-emerald-700' : 'text-red-700'}>
                    {test.learner ? 'Votre score' : `Score de ${info.peerName}`} : {score.score} %
                    {score.passed ? ' · réussi' : ` · ${QUIZ_PASS_SCORE} % requis`}
                  </strong>
                ) : !test.inRoom ? (
                  test.learner ? (
                    `Répondez au test ; rejoignez la visio pour le faire avec ${info.peerName}.`
                  ) : (
                    'Rejoignez la visio pour voir les réponses en direct.'
                  )
                ) : (
                  `${answered} sur ${lesson!.questions.length} réponses, visibles par tous.${test.control ? '' : ' Demandez la main pour répondre.'}`
                )}
              </span>
            </p>
          )}

          <div className="relative min-h-0 flex-1">
            {!details.open && !board.open && <OpenInfoTab info={details} alert={overtime} />}
            {board.open && (
              <div className="absolute inset-0 z-20">
                <Whiteboard
                  board={board}
                  self={room?.self}
                  disabled={!control}
                  note={
                    !room
                      ? 'Sur cet appareil seulement : rejoignez la visio pour partager une ardoise.'
                      : control
                        ? 'Partagée en direct, effacée à la fin de la séance : enregistrez les pages à garder.'
                        : 'Vous regardez : levez la main pour écrire.'
                  }
                  onOp={changeBoard}
                  onClose={control ? () => changeBoard({ type: 'open', open: false }) : undefined}
                />
              </div>
            )}
            {query.isError ? (
              <ErrorState error={query.error} onRetry={() => void query.refetch()} />
            ) : !lesson ? (
              <Spinner />
            ) : (
              <SharedReader
                lesson={lesson}
                sharing={sharing}
                jump={jump}
                onSections={setSections}
                resume={start}
                onPosition={savePosition}
                footer={
                  shown &&
                  current && (
                    <LessonFooter
                      completed={current.completed}
                      isQuiz={current.type === 'QUIZ'}
                      endsChapter={modules.some((m) => m.lessons.at(-1)?.id === current.id)}
                      hasNext={!!next}
                      learner={learner}
                      pending={complete.isPending}
                      locked={!control}
                      error={
                        complete.variables === current.id ? complete.error?.message : undefined
                      }
                      onNext={() => void finish()}
                    />
                  )
                }
                quiz={
                  quizShown && (
                    <QuizForm
                      key={lesson.id}
                      questions={lesson.questions}
                      bestScore={null}
                      result={test.quiz.result ?? undefined}
                      pending={test.pending}
                      error={test.error}
                      shared={{ answers: test.quiz.answers, onChange: test.change }}
                      readOnly={!test.control}
                      canSubmit={test.learner}
                      followResult={false}
                      onSubmit={test.submit}
                      onRetry={test.retry}
                    />
                  )
                }
              />
            )}
          </div>
        </main>
      </div>

      {room && <CallChat call={call} />}
      {notes && <NotesPanel slug={info.courseSlug} onClose={() => setNotes(false)} />}

      <ChapterTimeAlert
        enrollmentId={info.enrollmentId}
        chapter={chapter}
        seconds={spent}
        learnerName={learner ? undefined : info.peerName}
        quitLabel="Quitter la salle"
        onQuit={() =>
          void navigate(learner ? `/formations/${info.courseSlug}` : '/studio/apprenants')
        }
      />
    </div>
  );
}

export function ClassroomPage() {
  const { enrollmentId = '' } = useParams();
  const id = encodeURIComponent(enrollmentId);
  useTitle('Salle de cours');
  const info = useQuery({
    queryKey: ['call', enrollmentId],
    queryFn: () => api<CallInfo>(`/calls/${id}`),
  });
  const course = useQuery({
    queryKey: ['classroom', enrollmentId],
    queryFn: () => api<ClassroomOutline>(`/calls/${id}/course`),
    // Le montant facturé avance avec le temps passé.
    refetchInterval: 30_000,
  });
  // Lu à chaque ouverture, jamais repris d'une visite précédente.
  const resume = useQuery({
    queryKey: ['classroom-position', enrollmentId],
    queryFn: () => api<WorkPosition>(`/calls/${id}/position`),
    gcTime: 0,
    staleTime: Infinity,
  });
  const error = info.error ?? course.error;
  if (error) return <ErrorState error={error} />;
  // Sans l'endroit retenu (panne passagère), la salle s'ouvre au début.
  if (!info.data || !course.data || resume.isPending) return <Spinner />;
  return (
    <Classroom
      key={enrollmentId}
      info={info.data}
      outline={course.data}
      resume={resume.data?.position ?? null}
    />
  );
}
