import {
  LEARNERS_ONLY_MESSAGE,
  LESSON_TYPE_LABELS,
  LEVEL_LABELS,
  type CourseDetail,
  type ReviewInput,
} from '@formeo/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Award,
  BarChart3,
  BookOpen,
  Check,
  ChevronDown,
  CirclePlay,
  CircleQuestionMark,
  Clock,
  FileText,
  Globe,
  PenTool,
  Star,
  Users,
  Video,
} from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent, type RefObject } from 'react';
import { Link, useParams, useNavigate } from 'react-router';
import { CircuitBackground } from '../components/CircuitBackground';
import { CourseActions } from '../components/CourseActions';
import { CourseCover } from '../components/CourseCover';
import { CoursePrice } from '../components/CoursePrice';
import { DownloadPdf } from '../components/DownloadPdf';
import { FavoriteButton } from '../components/FavoriteButton';
import { LearnerAccount } from '../components/LearnerAccount';
import { LevelBadge } from '../components/LevelBadge';
import { ProfileButton } from '../components/Profile';
import { Markdown } from '../components/Markdown';
import { ownPaymentsPath, PaymentsButton } from '../components/PaymentsDialog';
import { Reveal } from '../components/motion';
import { ownTimingPath, TimingButton } from '../components/TimingDetails';
import { useToast } from '../components/Toast';
import { Alert, Avatar, ErrorState, ProgressRing, Rating, Spinner, Stars } from '../components/ui';
import { api } from '../lib/api';
import { formatRange, formatSessions, schedule } from '../lib/chronology';
import {
  courseLength,
  formatAr,
  formatDate,
  formatDuration,
  formatRating,
  plural,
} from '../lib/format';
import { useMe, useTitle } from '../lib/hooks';

export const lessonIcons = { VIDEO: CirclePlay, READING: FileText, QUIZ: CircleQuestionMark };

function useCourseMutation<T>(
  slug: string,
  success: string,
  fn: (input: T) => Promise<CourseDetail>,
) {
  const client = useQueryClient();
  const notify = useToast();
  return useMutation({
    mutationFn: fn,
    onSuccess: async (course) => {
      client.setQueryData(['course', slug], course);
      notify(success);
      await Promise.all(
        [['courses'], ['enrollments']].map((queryKey) => client.invalidateQueries({ queryKey })),
      );
    },
  });
}

/** Le bouton principal de la fiche, selon la situation du visiteur. */
function EnrollAction({ course }: { course: CourseDetail }) {
  const me = useMe();
  const enroll = useCourseMutation<void>(course.slug, 'Inscription enregistrée.', () =>
    api(`/courses/${course.slug}/enroll`, { method: 'POST' }),
  );
  const big = 'btn btn-primary btn-lg w-full';
  const { enrollment } = course;

  if (course.suspended && !course.canEdit) {
    return <Alert>Cette formation est suspendue pour le moment.</Alert>;
  }

  if (enrollment) {
    if (!enrollment.nextLessonId) return null;
    return (
      <Link to={`/apprendre/${course.slug}/${enrollment.nextLessonId}`} className={big}>
        <CirclePlay className="size-5" aria-hidden />
        {enrollment.completedAt
          ? 'Revoir la formation'
          : enrollment.completedLessons
            ? 'Continuer la formation'
            : 'Commencer la formation'}
      </Link>
    );
  }
  if (me.data && me.data.role !== 'STUDENT') {
    return <p className="rounded-xl bg-brand-50 p-4 text-sm">{LEARNERS_ONLY_MESSAGE}</p>;
  }
  if (!course.published) return null;
  if (!me.data) {
    return (
      <Link
        to={`/inscription?redirect=${encodeURIComponent(`/formations/${course.slug}`)}`}
        className={big}
      >
        S’inscrire
      </Link>
    );
  }
  return (
    <div className="space-y-3">
      <button
        type="button"
        className={big}
        disabled={enroll.isPending}
        onClick={() => enroll.mutate()}
      >
        {enroll.isPending ? 'Inscription…' : 'S’inscrire'}
      </button>
      {enroll.isError && <Alert>{enroll.error.message}</Alert>}
    </div>
  );
}

function EnrollCard({ course }: { course: CourseDetail }) {
  const navigate = useNavigate();
  const { enrollment } = course;
  const quizzes = course.modules.flatMap((m) => m.lessons).filter((l) => l.type === 'QUIZ').length;
  const included = [
    { icon: Clock, text: courseLength(course) },
    {
      icon: BookOpen,
      text: `${plural(course.moduleCount, 'module')} · ${plural(course.lessonCount, 'leçon')}`,
    },
    ...(quizzes
      ? [{ icon: CircleQuestionMark, text: plural(quizzes, 'quiz corrigé', 'quiz corrigés') }]
      : []),
    { icon: BarChart3, text: `Niveau ${LEVEL_LABELS[course.level].toLowerCase()}` },
    { icon: Globe, text: course.language },
  ];
  return (
    <div className="card group overflow-hidden shadow-lift">
      <CourseCover
        category={course.category.slug}
        level={course.level}
        className="hidden aspect-video lg:block"
      />
      <div className="space-y-4 p-6">
        {enrollment && (
          <div className="flex items-center gap-4">
            <ProgressRing percent={enrollment.percent} label="Progression" />
            <p className="leading-snug">
              <strong className="block">
                {enrollment.completedAt ? 'Formation terminée 🎉' : 'Vous êtes inscrit'}
              </strong>
              <span className="text-sm text-muted">
                {enrollment.completedLessons} / {enrollment.totalLessons} leçons terminées
              </span>
            </p>
          </div>
        )}
        <CoursePrice
          price={course.price}
          modules={course.modules}
          showHourly={course.hourlyPriceShown}
          perHour={course.estimatedHourly}
        />
        {course.billing && (
          <LearnerAccount
            billing={course.billing}
            seconds={course.studySeconds ?? 0}
            finalSeconds={enrollment?.finalSeconds}
            className="rounded-xl border border-brand-200 p-3"
          />
        )}
        <EnrollAction course={course} />
        {enrollment && !course.suspended && (
          <div className="flex flex-wrap justify-center gap-1">
            <TimingButton path={ownTimingPath(course.slug)} title={course.title} />
            <PaymentsButton path={ownPaymentsPath(course.slug)} title={course.title} />
          </div>
        )}
        {course.published && !course.suspended && (
          <FavoriteButton course={course} withLabel className="w-full" />
        )}
        {enrollment?.certificateCode && (
          <Link
            to={`/certificats/${enrollment.certificateCode}`}
            className="btn btn-secondary w-full"
          >
            <Award className="size-5" aria-hidden /> Voir mon certificat
          </Link>
        )}
        {((enrollment?.completedAt && !course.suspended) || course.canEdit) && (
          <DownloadPdf slug={course.slug} className="btn btn-secondary w-full" />
        )}
        {enrollment && !course.canEdit && !course.suspended && (
          <Link to={`/apprendre/${course.slug}?visio=1`} className="btn btn-secondary w-full">
            <Video className="size-5" aria-hidden /> Visio avec le formateur
          </Link>
        )}
        {course.canEdit && (
          <Link to={`/studio/${course.id}`} className="btn btn-ghost w-full">
            <PenTool className="size-4" aria-hidden /> Modifier dans le studio
          </Link>
        )}
        {course.canEdit && (
          <CourseActions
            course={course}
            className="justify-center border-t border-line pt-4"
            onDeleted={() => navigate('/studio')}
          />
        )}
        <ul className="space-y-2.5 border-t border-line pt-4">
          {included.map(({ icon: Icon, text }) => (
            <li key={text} className="flex items-center gap-3">
              <Icon className="size-5 shrink-0 text-brand-500" aria-hidden />
              {text}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function ReviewForm({ course }: { course: CourseDetail }) {
  const [rating, setRating] = useState(course.myReview?.rating ?? 0);
  const [hover, setHover] = useState(0);
  const [comment, setComment] = useState(course.myReview?.comment ?? '');
  const save = useCourseMutation<ReviewInput>(
    course.slug,
    'Merci, votre avis est enregistré.',
    (body) => api(`/courses/${course.slug}/review`, { method: 'PUT', body }),
  );
  const submit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate({ rating, comment });
  };
  const words = ['', 'Décevant', 'Moyen', 'Bien', 'Très bien', 'Excellent'];

  return (
    <form onSubmit={submit} className="card space-y-3 border-brand-200 bg-brand-50 p-6">
      <fieldset>
        <legend className="text-lg font-bold">
          {course.myReview ? 'Modifier mon avis' : 'Donner mon avis'}
        </legend>
        <div className="mt-2 flex items-center gap-1" onPointerLeave={() => setHover(0)}>
          {[1, 2, 3, 4, 5].map((n) => (
            <label
              key={n}
              className="cursor-pointer rounded-lg p-0.5 has-focus-visible:outline-2"
              onPointerEnter={() => setHover(n)}
            >
              <input
                type="radio"
                name="rating"
                className="sr-only"
                checked={rating === n}
                onChange={() => setRating(n)}
              />
              <span className="sr-only">{plural(n, 'étoile')}</span>
              <Star
                aria-hidden
                className={`size-9 transition-all duration-200 ease-spring ${n <= (hover || rating) ? 'scale-110 fill-amber-400 text-amber-400' : 'text-brand-300'}`}
              />
            </label>
          ))}
          <span aria-hidden className="ml-2 font-semibold text-muted">
            {words[hover || rating]}
          </span>
        </div>
      </fieldset>
      <textarea
        className="input"
        rows={3}
        maxLength={2000}
        value={comment}
        onChange={(event) => setComment(event.target.value)}
        aria-label="Commentaire (facultatif)"
        placeholder="Qu’avez-vous apprécié ? (facultatif)"
      />
      <button type="submit" className="btn btn-primary" disabled={!rating || save.isPending}>
        Publier mon avis
      </button>
      {save.isError && <Alert>{save.error.message}</Alert>}
    </form>
  );
}

function Syllabus({ course }: { course: CourseDetail }) {
  const timeline = schedule(course);
  return (
    // Frise chronologique : un repère par chapitre, dans l'ordre de la formation.
    <ol className="relative space-y-3 before:absolute before:top-6 before:bottom-6 before:left-[7px] before:w-0.5 before:bg-brand-200">
      {course.modules.map((module, index) => (
        <li key={module.id} className="relative pl-8">
          <span
            aria-hidden
            className="absolute top-9 left-0 size-4 rounded-full border-4 border-brand-600 bg-white"
          />
          <details
            open={index === 0}
            className="accordion card group transition-colors open:border-brand-300"
          >
            <summary className="flex list-none items-center gap-4 rounded-2xl p-5 hover:bg-brand-50/60">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-brand-100 font-extrabold text-brand-700 transition-colors group-open:bg-brand-600 group-open:text-white">
                {index + 1}
              </span>
              <span className="flex-1">
                <span className="block text-sm font-bold text-brand-600 tabular-nums">
                  {formatRange(timeline[index]!)}
                  {timeline[index]!.sessions && ` · ${formatSessions(timeline[index]!.sessions!)}`}
                </span>
                <span className="block text-lg leading-snug font-bold">{module.title}</span>
                <span className="text-sm text-muted">
                  {plural(module.lessons.length, 'leçon')} ·{' '}
                  {formatDuration(module.lessons.reduce((t, l) => t + l.durationMinutes, 0))}
                  {course.hourlyPriceShown && (
                    <>
                      {' · '}
                      <span className="font-semibold text-ink">
                        {module.hourlyRateAr
                          ? `${formatAr(module.hourlyRateAr)} / heure`
                          : 'Tarif non défini'}
                      </span>
                    </>
                  )}
                </span>
              </span>
              <ChevronDown
                className="size-5 shrink-0 text-brand-600 transition-transform duration-300 group-open:rotate-180"
                aria-hidden
              />
            </summary>
            <div className="space-y-3 px-5 pb-5">
              {module.description && <p className="text-muted">{module.description}</p>}
              <ul className="divide-y divide-line">
                {module.lessons.map((lesson, position) => {
                  const Icon = lessonIcons[lesson.type];
                  return (
                    <li key={lesson.id} className="flex items-center gap-3 py-2.5">
                      <Icon className="size-5 shrink-0 text-brand-500" aria-hidden />
                      <span className="flex-1">{lesson.title}</span>
                      {course.canEdit && (
                        <Link
                          to={`/studio/${course.id}/lecons/${lesson.id}`}
                          className="icon-btn"
                          aria-label={`Modifier la leçon ${lesson.title}`}
                          title="Modifier la leçon"
                        >
                          <PenTool className="size-4" aria-hidden />
                        </Link>
                      )}
                      <span className="shrink-0 text-right text-sm text-muted">
                        <span className="block tabular-nums">
                          {formatRange(timeline[index]!.lessons[position]!)}
                        </span>
                        <span className="max-sm:sr-only">{LESSON_TYPE_LABELS[lesson.type]} · </span>
                        {formatDuration(lesson.durationMinutes)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          </details>
        </li>
      ))}
    </ol>
  );
}

const sections = [
  { id: 'a-propos', label: 'À propos' },
  { id: 'programme', label: 'Programme' },
  { id: 'avis', label: 'Avis' },
];

/** Onglets collés sous l'en-tête : la section à l'écran est soulignée. */
function SectionNav() {
  const [current, setCurrent] = useState(sections[0]!.id);
  useEffect(() => {
    const onScroll = () => {
      const passed = sections.filter(
        ({ id }) => (document.getElementById(id)?.getBoundingClientRect().top ?? Infinity) < 240,
      );
      const atEnd = window.innerHeight + window.scrollY >= document.body.scrollHeight - 4;
      setCurrent(
        (atEnd && window.scrollY > 0 ? sections.at(-1) : (passed.at(-1) ?? sections[0]))!.id,
      );
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  return (
    <nav
      aria-label="Sections"
      className="sticky top-[7.9rem] z-20 flex gap-8 border-b border-line bg-white/90 py-3 backdrop-blur md:top-[4.3rem]"
    >
      {sections.map(({ id, label }) => (
        <a
          key={id}
          href={`#${id}`}
          aria-current={current === id ? 'true' : undefined}
          className={`nav-link ${current === id ? 'active' : ''}`}
        >
          {label}
        </a>
      ))}
    </nav>
  );
}

/** Sur mobile, le bouton principal reste à portée une fois la carte dépassée. */
function MobileBar({
  course,
  target,
}: {
  course: CourseDetail;
  target: RefObject<HTMLElement | null>;
}) {
  const [visible, setVisible] = useState(false);
  const role = useMe().data?.role;
  useEffect(() => {
    if (!target.current || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(([entry]) =>
      setVisible(!!entry && !entry.isIntersecting && entry.boundingClientRect.top < 0),
    );
    observer.observe(target.current);
    return () => observer.disconnect();
  }, [target]);
  // Rien à proposer à qui ne peut pas suivre de formation.
  if (!visible || (!course.published && !course.enrollment) || (role && role !== 'STUDENT')) {
    return null;
  }
  return (
    <div className="no-print fixed inset-x-0 bottom-0 z-30 animate-fade-up border-t border-line bg-white/95 p-3 shadow-lift backdrop-blur lg:hidden">
      <EnrollAction course={course} />
    </div>
  );
}

export function CoursePage() {
  const { slug = '' } = useParams();
  const query = useQuery({
    queryKey: ['course', slug],
    queryFn: () => api<CourseDetail>(`/courses/${encodeURIComponent(slug)}`),
    // Au retour d'une leçon, le temps écoulé est relu.
    refetchOnMount: 'always',
  });
  useTitle(query.data?.title);
  const card = useRef<HTMLElement>(null);

  if (query.isPending) return <Spinner />;
  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  const course = query.data;

  return (
    <>
      <section className="relative overflow-hidden bg-night text-white">
        <CircuitBackground />
        <div className="container-page relative py-10 lg:min-h-80 lg:py-14">
          <div className="space-y-4 *:animate-fade-up lg:mr-[420px]">
            <nav aria-label="Fil d’Ariane" className="text-sm text-brand-200">
              <Link to="/formations" className="hover:text-white hover:underline">
                Catalogue
              </Link>
              {' › '}
              <Link
                to={`/formations?category=${course.category.slug}`}
                className="hover:text-white hover:underline"
              >
                {course.category.name}
              </Link>
            </nav>
            <p className="flex flex-wrap items-center gap-2">
              <LevelBadge level={course.level} className="!text-sm" />
              {course.suspended ? (
                <span className="chip !bg-red-200 !text-red-950">Formation suspendue</span>
              ) : (
                !course.published && (
                  <span className="chip !bg-amber-300 !text-amber-950">Non publiée</span>
                )
              )}
            </p>
            <h1 className="text-3xl leading-tight font-extrabold [animation-delay:80ms] sm:text-5xl">
              {course.title}
            </h1>
            <p className="text-xl text-brand-200 [animation-delay:140ms]">{course.subtitle}</p>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 [animation-delay:200ms]">
              {course.ratingCount > 0 && (
                <span className="inline-flex items-center gap-2">
                  <strong className="text-lg text-amber-300">
                    {formatRating(course.ratingAvg)}
                  </strong>
                  <Stars value={Math.round(course.ratingAvg)} />
                  <span className="text-brand-200">({course.ratingCount} avis)</span>
                </span>
              )}
              <span className="inline-flex items-center gap-2">
                <Users className="size-5 text-glow" aria-hidden />
                {plural(course.enrollmentCount, 'personne inscrite', 'personnes inscrites')}
              </span>
            </div>
            <p className="flex items-center gap-3 [animation-delay:260ms]">
              <Avatar
                name={course.instructor.name}
                src={course.instructor.avatarUrl}
                className="size-10 ring-2 ring-white/40"
              />
              <span>
                Formation proposée par{' '}
                <ProfileButton userId={course.instructor.id} name={course.instructor.name}>
                  <strong>{course.instructor.name}</strong>
                </ProfileButton>
              </span>
            </p>
          </div>
        </div>
      </section>

      <div className="container-page grid gap-x-10 lg:grid-cols-[minmax(0,1fr)_380px]">
        <aside
          ref={card}
          className="relative mt-6 animate-fade-up self-start lg:sticky lg:top-24 lg:order-last lg:-mt-64"
        >
          <EnrollCard course={course} />
        </aside>

        <div className="mt-6 lg:mt-4">
          <SectionNav />
          <div className="space-y-14">
            <section id="a-propos" className="scroll-mt-48 space-y-8 pt-8 md:scroll-mt-32">
              {course.outcomes.length > 0 && (
                <Reveal>
                  <div className="card border-brand-200 bg-linear-to-br from-brand-50 to-white p-6">
                    <h2 className="mb-4 text-2xl font-bold">Ce que vous apprendrez</h2>
                    <ul className="grid gap-3 sm:grid-cols-2">
                      {course.outcomes.map((outcome, i) => (
                        <li key={i} className="flex gap-3">
                          <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-brand-600 text-white">
                            <Check className="size-3.5" strokeWidth={3} aria-hidden />
                          </span>
                          {outcome}
                        </li>
                      ))}
                    </ul>
                  </div>
                </Reveal>
              )}
              {(course.prerequisites || course.deliverable) && (
                <dl className="grid gap-4 sm:grid-cols-2">
                  {[
                    ['Prérequis', course.prerequisites],
                    ['Livrable', course.deliverable],
                  ]
                    .filter(([, text]) => text)
                    .map(([term, text]) => (
                      <div key={term} className="card p-5">
                        <dt className="font-bold">{term}</dt>
                        <dd className="mt-1">{text}</dd>
                      </div>
                    ))}
                </dl>
              )}
              {course.skills.length > 0 && (
                <Reveal>
                  <h2 className="mb-3 text-xl font-bold">Outils et compétences</h2>
                  <ul className="flex flex-wrap gap-2">
                    {course.skills.map((skill, i) => (
                      <li key={i} className="chip transition-transform hover:-translate-y-0.5">
                        {skill}
                      </li>
                    ))}
                  </ul>
                </Reveal>
              )}
              <Reveal>
                <h2 className="mb-3 text-xl font-bold">Description</h2>
                <Markdown>{course.description}</Markdown>
                <p className="mt-3 text-sm text-muted">
                  Mise à jour le {formatDate(course.updatedAt)}
                </p>
              </Reveal>
              <Reveal>
                <div className="card flex items-center gap-4 p-5">
                  <Avatar
                    name={course.instructor.name}
                    src={course.instructor.avatarUrl}
                    className="size-16 text-xl"
                  />
                  <div>
                    <p className="eyebrow">Votre formateur</p>
                    <p className="text-lg font-bold">
                      <ProfileButton userId={course.instructor.id} name={course.instructor.name}>
                        {course.instructor.name}
                      </ProfileButton>
                    </p>
                    <p className="text-muted">
                      {course.instructor.headline && `${course.instructor.headline} · `}
                      {plural(course.instructor.courseCount, 'formation')}
                    </p>
                  </div>
                </div>
              </Reveal>
            </section>

            <section id="programme" className="scroll-mt-48 md:scroll-mt-32">
              <h2 className="mb-4 text-2xl font-bold">Programme et chronologie</h2>
              {course.modules.length ? (
                <Syllabus course={course} />
              ) : (
                <p className="text-muted">Aucun module pour l’instant.</p>
              )}
            </section>

            <section id="avis" className="scroll-mt-48 space-y-5 md:scroll-mt-32">
              <h2 className="text-2xl font-bold">Avis des apprenants</h2>
              <Rating value={course.ratingAvg} count={course.ratingCount} />
              {course.enrollment && <ReviewForm key={course.id} course={course} />}
              <ul className="grid gap-4 sm:grid-cols-2">
                {course.reviews.map((review, i) => (
                  <li key={review.id}>
                    <Reveal delay={(i % 2) * 90} className="h-full">
                      <figure className="card card-hover flex h-full flex-col gap-3 p-5">
                        <Stars value={review.rating} />
                        {review.comment && (
                          <blockquote className="flex-1 break-words">{review.comment}</blockquote>
                        )}
                        <figcaption className="mt-auto flex items-center gap-2 text-sm text-muted">
                          <Avatar
                            name={review.userName}
                            src={review.userAvatarUrl}
                            className="size-8 text-xs"
                          />
                          <span>
                            <strong className="block text-ink">{review.userName}</strong>
                            {formatDate(review.updatedAt)}
                          </span>
                        </figcaption>
                      </figure>
                    </Reveal>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </div>
      </div>

      <MobileBar course={course} target={card} />
    </>
  );
}
