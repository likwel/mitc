import type { CourseCard as Course } from '@formeo/shared';
import { ArrowRight, Clock } from 'lucide-react';
import { Link } from 'react-router';
import { courseLength, formatHourlyPrice } from '../lib/format';
import { CourseCover } from './CourseCover';
import { FavoriteButton } from './FavoriteButton';
import { LevelBadge } from './LevelBadge';
import { Reveal } from './motion';
import { Avatar, Rating } from './ui';

export function CourseCard({ course }: { course: Course }) {
  return (
    <article className="card card-hover group relative flex h-full flex-col overflow-hidden">
      <div className="relative">
        <CourseCover
          category={course.category.slug}
          level={course.level}
          className="aspect-video"
        />
        <LevelBadge level={course.level} className="absolute top-3 left-3 shadow" />
        <FavoriteButton course={course} className="absolute top-2.5 right-2.5 z-10" />
      </div>
      <div className="flex flex-1 flex-col gap-2 p-4">
        <p className="text-xs font-bold tracking-wider text-plum uppercase">
          {course.category.name}
        </p>
        <h3 className="line-clamp-2 text-lg leading-snug font-bold transition-colors group-hover:text-brand-600">
          {/* Le lien couvre toute la carte. */}
          <Link to={`/formations/${course.slug}`} className="after:absolute after:inset-0">
            {course.title}
          </Link>
        </h3>
        <p className="line-clamp-2 text-sm text-muted">{course.subtitle}</p>
        <p className="mt-auto flex items-center gap-2 pt-2 text-sm font-semibold">
          <Avatar
            name={course.instructorName}
            src={course.instructorAvatarUrl}
            className="size-7 text-xs"
          />
          {course.instructorName}
        </p>
        <p className="flex items-center gap-1 text-sm text-muted">
          <Clock className="size-4" aria-hidden />
          {courseLength(course)}
        </p>
        {course.ratingCount > 0 && <Rating value={course.ratingAvg} count={course.ratingCount} />}
        <div className="mt-1 flex min-h-12 items-center justify-between border-t border-line pt-3">
          {/* Le prix n'apparaît dans les listes que si le créateur l'a demandé. */}
          {course.price ? (
            <p className="leading-tight">
              <span className="block text-xs text-muted">Prix par heure</span>
              <strong className="text-lg">{formatHourlyPrice(course.price)}</strong>
            </p>
          ) : (
            <span className="text-sm font-bold text-brand-700">Voir la formation</span>
          )}
          <span
            aria-hidden
            className="flex size-8 items-center justify-center rounded-full bg-brand-100 text-brand-700 transition-all duration-300 ease-out-soft group-hover:translate-x-1 group-hover:bg-brand-600 group-hover:text-white"
          >
            <ArrowRight className="size-4" />
          </span>
        </div>
      </div>
    </article>
  );
}

const grid = 'grid gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4';

export function CourseGrid({ courses }: { courses: Course[] }) {
  return (
    <ul className={grid}>
      {courses.map((course, index) => (
        <li key={course.id}>
          <Reveal delay={(index % 4) * 80} className="h-full">
            <CourseCard course={course} />
          </Reveal>
        </li>
      ))}
    </ul>
  );
}

/** Silhouettes affichées pendant le chargement : la page ne saute pas à l'arrivée des cours. */
export function CourseGridSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div role="status" className={grid}>
      <span className="sr-only">Chargement des formations…</span>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} aria-hidden className="card overflow-hidden">
          <div className="skeleton aspect-video rounded-none" />
          <div className="space-y-3 p-4">
            <div className="skeleton h-3 w-1/3" />
            <div className="skeleton h-5 w-11/12" />
            <div className="skeleton h-4 w-full" />
            <div className="skeleton h-4 w-2/3" />
          </div>
        </div>
      ))}
    </div>
  );
}
