import { LEVELS, type Category, type CourseList, type CourseSort } from '@formeo/shared';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  Award,
  CircleCheck,
  Compass,
  GraduationCap,
  Sparkles,
  Zap,
} from 'lucide-react';
import { useState, type CSSProperties, type PointerEvent } from 'react';
import { Link } from 'react-router';
import { CircuitBackground } from '../components/CircuitBackground';
import { CourseGrid, CourseGridSkeleton } from '../components/CourseCard';
import { LogoMark } from '../components/Logo';
import { CountUp, prefersReducedMotion, Reveal } from '../components/motion';
import { ScrollRow } from '../components/ScrollRow';
import { ErrorState, SegmentedTabs } from '../components/ui';
import { api } from '../lib/api';
import { categoryTheme } from '../lib/categories';
import { homePath, plural } from '../lib/format';
import { useDomains, useMe, useTitle } from '../lib/hooks';

const topics = ['JavaScript', 'SQL', 'Power BI', 'Python', 'Prompt'];

/** Les calques du visuel suivent doucement le pointeur, à des profondeurs différentes. */
function followPointer(event: PointerEvent<HTMLElement>) {
  if (event.pointerType !== 'mouse' || prefersReducedMotion()) return;
  const box = event.currentTarget.getBoundingClientRect();
  event.currentTarget.style.setProperty(
    '--px',
    String((event.clientX - box.left) / box.width - 0.5),
  );
  event.currentTarget.style.setProperty(
    '--py',
    String((event.clientY - box.top) / box.height - 0.5),
  );
}
const depth = (pixels: number) =>
  ({
    transform: `translate3d(calc(var(--px, 0) * ${pixels}px), calc(var(--py, 0) * ${pixels}px), 0)`,
    transition: 'transform 0.4s var(--ease-out-soft)',
  }) as CSSProperties;

function HeroVisual() {
  const glass =
    'flex items-center gap-3 rounded-2xl bg-white/95 px-4 py-3 text-ink shadow-lift backdrop-blur';
  return (
    <div aria-hidden className="relative mx-auto aspect-square w-full max-w-md">
      <div className="absolute inset-[8%] animate-breathe rounded-full bg-brand-400/35 blur-3xl" />
      <div className="absolute inset-[2%] animate-[spin_40s_linear_infinite] rounded-full border border-dashed border-white/20">
        <span className="absolute top-1/2 -left-1.5 size-3 rounded-full bg-glow shadow-[0_0_16px_4px] shadow-glow/60" />
        <span className="absolute top-[14%] right-[14%] size-2 rounded-full bg-white" />
      </div>
      <div className="absolute inset-[13%]" style={depth(14)}>
        <div className="flex size-full animate-float items-center justify-center rounded-full bg-white shadow-[0_30px_80px_-20px_rgb(0_0_0/0.65)]">
          <LogoMark className="size-[82%]" animated live />
        </div>
      </div>
      <div className="absolute top-[8%] -left-1 sm:-left-6" style={depth(34)}>
        <div className={`${glass} animate-[fade-up_0.7s_1.2s_backwards]`}>
          <CircleCheck className="size-8 text-emerald-500" />
          <span className="leading-tight">
            <strong className="block">Quiz réussi</strong>
            <span className="text-sm text-muted">Correction immédiate</span>
          </span>
        </div>
      </div>
      <div className="absolute top-[72%] -right-1 sm:-right-5" style={depth(-30)}>
        <div className={`${glass} animate-[fade-up_0.7s_1.45s_backwards]`}>
          <span className="flex size-10 items-center justify-center rounded-xl bg-amber-100">
            <Award className="size-6 text-amber-600" />
          </span>
          <span className="leading-tight">
            <strong className="block">Certificat</strong>
            <span className="text-sm text-muted">Vérifiable en ligne</span>
          </span>
        </div>
      </div>
      <div className="absolute -bottom-2 left-0 w-52" style={depth(22)}>
        <div
          className={`${glass} animate-[fade-up_0.7s_1.7s_backwards] flex-col !items-stretch !gap-2`}
        >
          <span className="flex justify-between text-sm font-bold">
            Progression <span className="text-brand-600">75 %</span>
          </span>
          <span className="h-2 overflow-hidden rounded-full bg-brand-100">
            <span className="block h-full w-3/4 origin-left rounded-full bg-brand-gradient [animation:grow_1.4s_1.9s_var(--ease-out-soft)_backwards]" />
          </span>
        </div>
      </div>
    </div>
  );
}

function Hero() {
  const me = useMe();
  return (
    <section className="relative overflow-hidden bg-night text-white" onPointerMove={followPointer}>
      <CircuitBackground />
      <div className="container-page relative grid items-center gap-10 pt-12 pb-24 lg:grid-cols-[1.15fr_1fr] lg:pt-16 lg:pb-28">
        <div className="*:animate-fade-up">
          <p className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 py-1.5 text-sm font-semibold backdrop-blur">
            <Sparkles className="size-4 text-glow" aria-hidden />
            Du niveau débutant à expert
          </p>
          <h1 className="mt-5 text-5xl leading-[1.05] font-extrabold [animation-delay:80ms] sm:text-6xl lg:text-7xl">
            Apprenez{' '}
            <span className="bg-linear-to-r from-glow via-white to-sky-300 bg-clip-text text-transparent">
              sans limites
            </span>
          </h1>
          <p className="mt-5 max-w-xl text-xl text-brand-200 [animation-delay:160ms]">
            Développez des compétences utiles en développement web, data et intelligence
            artificielle, avec des formations pratiques conçues pour avancer pas à pas.
          </p>
          <div className="mt-8 flex flex-wrap gap-3 [animation-delay:240ms]">
            <Link
              to={me.data ? homePath(me.data.role) : '/inscription'}
              className="btn btn-light btn-lg"
            >
              {!me.data
                ? 'Commencer maintenant'
                : me.data.role === 'STUDENT'
                  ? 'Reprendre mes formations'
                  : 'Ouvrir le studio'}
              <ArrowRight className="size-5" aria-hidden />
            </Link>
            <Link to="/formations" className="btn btn-glass btn-lg">
              Explorer le catalogue
            </Link>
          </div>
          <div className="mt-8 flex flex-wrap items-center gap-2 [animation-delay:320ms]">
            <span className="mr-1 text-sm text-brand-300">Recherches populaires :</span>
            {topics.map((topic) => (
              <Link
                key={topic}
                to={`/formations?q=${encodeURIComponent(topic)}`}
                className="rounded-full border border-white/20 px-3 py-1 text-sm font-semibold transition-all hover:-translate-y-0.5 hover:border-white/60 hover:bg-white/10"
              >
                {topic}
              </Link>
            ))}
          </div>
        </div>
        <div className="mx-auto w-full max-w-xs animate-fade-in sm:max-w-md">
          <HeroVisual />
        </div>
      </div>
    </section>
  );
}

function Stats({ categories }: { categories: Category[] }) {
  const courses = categories.reduce((total, category) => total + category.courseCount, 0);
  const stats = [
    { value: <CountUp value={courses} />, label: courses > 1 ? 'formations' : 'formation' },
    {
      value: <CountUp value={categories.length} />,
      label: categories.length > 1 ? 'domaines' : 'domaine',
    },
    { value: <CountUp value={LEVELS.length} />, label: 'niveaux' },
    { value: '70 %', label: 'de travaux pratiques' },
  ];
  return (
    <div className="container-page relative -mt-12">
      <dl className="card grid animate-fade-up grid-cols-2 gap-y-6 py-6 shadow-lift [animation-delay:350ms] md:grid-cols-4">
        {stats.map((stat) => (
          <div
            key={stat.label}
            className="flex flex-col-reverse items-center px-3 md:border-l md:border-line md:first:border-0"
          >
            <dt className="text-muted">{stat.label}</dt>
            <dd className="text-gradient text-3xl font-extrabold sm:text-4xl">{stat.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function SectionTitle({ eyebrow, title }: { eyebrow: string; title: string }) {
  return (
    <Reveal>
      <p className="eyebrow">{eyebrow}</p>
      <h2 className="mt-1 text-3xl font-extrabold sm:text-4xl">{title}</h2>
    </Reveal>
  );
}

const sorts: { value: CourseSort; label: string }[] = [
  { value: 'popular', label: 'Populaires' },
  { value: 'rating', label: 'Mieux notées' },
  { value: 'recent', label: 'Nouveautés' },
];

function Courses() {
  const [sort, setSort] = useState<CourseSort>('popular');
  const query = useQuery({
    queryKey: ['courses', { sort, pageSize: 8 }],
    queryFn: () => api<CourseList>(`/courses?sort=${sort}&pageSize=8`),
  });
  return (
    <section className="container-page mt-20">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-5">
        <SectionTitle eyebrow="Catalogue" title="Découvrez nos formations" />
        <SegmentedTabs
          label="Classement"
          value={sort}
          options={sorts}
          onChange={setSort}
          className="w-full sm:w-auto"
        />
      </div>
      {query.isPending ? (
        <CourseGridSkeleton />
      ) : query.isError ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      ) : query.data.items.length === 0 ? (
        <p className="text-muted">Les premières formations arrivent bientôt.</p>
      ) : (
        <CourseGrid key={sort} courses={query.data.items} />
      )}
      <div className="mt-10 text-center">
        <Link to={`/formations?sort=${sort}`} className="btn btn-secondary group !rounded-full">
          Voir tout le catalogue
          <ArrowRight
            className="size-4 transition-transform group-hover:translate-x-1"
            aria-hidden
          />
        </Link>
      </div>
    </section>
  );
}

const steps = [
  {
    icon: Compass,
    title: 'Choisissez',
    text: 'Parcourez le catalogue et inscrivez-vous en un clic à la formation qui vous convient.',
  },
  {
    icon: Zap,
    title: 'Apprenez',
    text: 'Suivez vidéos et lectures, puis vérifiez vos acquis avec des quiz corrigés aussitôt.',
  },
  {
    icon: GraduationCap,
    title: 'Réussissez',
    text: 'Terminez toutes les leçons et partagez votre certificat vérifiable.',
  },
];

export function HomePage() {
  useTitle();
  const me = useMe();
  const domains = useDomains();

  return (
    <>
      <Hero />
      {domains.length > 0 && <Stats categories={domains} />}

      <section className="container-page mt-20">
        <div className="mb-8">
          <SectionTitle eyebrow="Domaines" title="Explorez par catégorie" />
        </div>
        <ScrollRow rowClassName="-my-3 snap-x snap-mandatory scroll-px-1 px-1 py-3">
          <ul className="flex min-w-full gap-4 lg:grid lg:grid-cols-5">
            {domains.map((category, i) => {
              const { icon: Icon, from } = categoryTheme(category.slug);
              return (
                <li key={category.id} className="w-44 shrink-0 snap-start sm:w-52 lg:w-auto">
                  <Reveal delay={i * 60} className="h-full">
                    <Link
                      to={`/formations?category=${category.slug}`}
                      className="card card-hover group flex h-full flex-col items-center gap-3 p-5 text-center"
                    >
                      <span
                        className="flex size-16 items-center justify-center rounded-2xl text-white shadow-lg transition-transform duration-500 ease-spring group-hover:scale-110 group-hover:-rotate-6"
                        style={{ backgroundColor: from }}
                      >
                        <Icon className="size-8" strokeWidth={1.7} aria-hidden />
                      </span>
                      <span className="font-bold">{category.name}</span>
                      <span className="text-sm text-muted">
                        {plural(category.courseCount, 'formation')}
                      </span>
                    </Link>
                  </Reveal>
                </li>
              );
            })}
          </ul>
        </ScrollRow>
      </section>

      <Courses />

      <section className="mt-20 bg-surface py-20">
        <div className="container-page">
          <div className="mb-12 text-center">
            <SectionTitle eyebrow="Comment ça marche" title="Trois étapes vers votre certificat" />
          </div>
          <ol className="relative grid gap-6 md:grid-cols-3">
            <span
              aria-hidden
              className="absolute top-14 right-[16%] left-[16%] hidden border-t-2 border-dashed border-brand-300 md:block"
            />
            {steps.map(({ icon: Icon, title, text }, i) => (
              <li key={title} className="relative">
                <Reveal delay={i * 150} className="h-full">
                  <div className="card card-hover group h-full p-7 text-center">
                    <span className="relative mx-auto flex size-14 items-center justify-center rounded-full bg-brand-600 text-white ring-8 ring-white">
                      <Icon
                        className="size-7 transition-transform duration-500 ease-spring group-hover:scale-125"
                        aria-hidden
                      />
                      <span className="absolute -top-2 -right-2 flex size-7 items-center justify-center rounded-full bg-white text-sm font-extrabold text-brand-700 shadow">
                        {i + 1}
                      </span>
                    </span>
                    <h3 className="mt-5 text-xl font-bold">{title}</h3>
                    <p className="mt-2 text-muted">{text}</p>
                  </div>
                </Reveal>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="container-page mt-20">
        <Reveal>
          <div className="relative flex flex-col items-center gap-6 overflow-hidden rounded-3xl bg-brand-gradient px-6 py-12 text-center text-white md:flex-row md:px-12 md:text-left">
            <LogoMark className="relative size-32 shrink-0" tone="white" live />
            <div className="relative flex-1">
              <h2 className="text-3xl font-extrabold">Prêt à développer vos compétences ?</h2>
              <p className="mt-2 text-lg text-brand-100">
                Votre prochaine formation est à un clic.
              </p>
            </div>
            <Link
              to={me.data ? '/formations' : '/inscription'}
              className="btn btn-light btn-lg relative"
            >
              {me.data ? 'Trouver une formation' : 'Créer mon compte'}
            </Link>
          </div>
        </Reveal>
      </section>
    </>
  );
}
