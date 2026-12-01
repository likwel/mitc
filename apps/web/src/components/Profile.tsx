/**
 * Visiter le profil d'une personne, dans une fenêtre : qui elle est, et les formations qu'elle
 * propose ou suit (seulement celles que l'on a le droit de voir).
 */
import { ROLE_LABELS, type ProfileCourse, type PublicProfile } from '@formeo/shared';
import { useQuery } from '@tanstack/react-query';
import { X } from 'lucide-react';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Link, useLocation } from 'react-router';
import { api } from '../lib/api';
import { formatDate, formatDuration, plural } from '../lib/format';
import { CourseCover } from './CourseCover';
import { LevelBadge } from './LevelBadge';
import { Avatar, ErrorState, ProgressBar, Spinner } from './ui';

interface Visit {
  userId: number;
  /** En salle de cours : les formations s'ouvrent à côté, l'appel continue. */
  newTab?: boolean;
}

const ProfileContext = createContext<(visit: Visit) => void>(() => {});

/** Un nom ou une photo qui ouvre le profil de la personne. */
export function ProfileButton({
  userId,
  name,
  newTab,
  className = 'text-left hover:underline',
  children,
}: Visit & { name: string; className?: string; children: ReactNode }) {
  const visit = useContext(ProfileContext);
  return (
    <button
      type="button"
      className={className}
      aria-label={`Voir le profil de ${name}`}
      title={`Voir le profil de ${name}`}
      onClick={() => visit({ userId, newTab })}
    >
      {children}
    </button>
  );
}

function Course({
  course,
  newTab,
  onOpen,
}: {
  course: ProfileCourse;
  newTab?: boolean;
  onOpen: () => void;
}) {
  return (
    <li className="flex gap-3 py-3">
      <CourseCover
        category={course.category.slug}
        level={course.level}
        className="h-16 w-24 shrink-0 rounded-xl"
      />
      <div className="min-w-0 flex-1 space-y-1">
        <Link
          to={`/formations/${course.slug}`}
          className="line-clamp-2 leading-snug font-bold hover:underline"
          {...(newTab ? { target: '_blank', rel: 'noreferrer' } : { onClick: onOpen })}
        >
          {course.title}
          {newTab && <span className="sr-only"> (nouvel onglet)</span>}
        </Link>
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted">
          <LevelBadge level={course.level} />
          <span>
            {course.category.name} · {plural(course.lessonCount, 'leçon')} ·{' '}
            {formatDuration(course.durationMinutes)}
          </span>
        </p>
        {course.percent !== null && (
          <div className="flex items-center gap-2">
            <div className="flex-1">
              <ProgressBar percent={course.percent} label={`Progression : ${course.title}`} />
            </div>
            <span className="text-sm font-bold tabular-nums">{course.percent} %</span>
          </div>
        )}
      </div>
    </li>
  );
}

const groups: [ProfileCourse['relation'], string][] = [
  ['teaches', 'Formations proposées'],
  ['follows', 'Formations suivies'],
];

function ProfileDialog({ userId, newTab, onClose }: Visit & { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useId();
  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);
  const query = useQuery({
    queryKey: ['profile', userId],
    queryFn: () => api<PublicProfile>(`/users/${userId}/profile`),
    staleTime: 0,
  });
  const person = query.data;
  return (
    <dialog
      ref={dialog}
      aria-labelledby={heading}
      onClose={onClose}
      className="m-auto max-h-[min(44rem,calc(100dvh-2rem))] w-[min(34rem,calc(100%-1rem))] rounded-3xl p-0 text-left text-base font-normal whitespace-normal text-ink shadow-lift backdrop:bg-brand-950/60 backdrop:backdrop-blur-sm open:animate-pop"
    >
      <div className="space-y-4 p-5 sm:p-6">
        <div className="flex items-start gap-4">
          {person && (
            <Avatar name={person.name} src={person.avatarUrl} className="size-20 text-2xl" />
          )}
          <div className="min-w-0 flex-1">
            <h2 id={heading} className="text-xl font-bold break-words">
              {person?.name ?? 'Profil'}
            </h2>
            {person && (
              <>
                <p className="chip mt-1">{ROLE_LABELS[person.role]}</p>
                {person.headline && <p className="mt-1 break-words">{person.headline}</p>}
                <p className="text-sm text-muted">
                  Membre depuis le {formatDate(person.memberSince)}
                </p>
              </>
            )}
          </div>
          <button
            type="button"
            className="icon-btn"
            aria-label="Fermer le profil"
            onClick={() => dialog.current?.close()}
          >
            <X aria-hidden />
          </button>
        </div>
        {!person ? (
          query.isError ? (
            <ErrorState error={query.error} onRetry={() => void query.refetch()} />
          ) : (
            <Spinner />
          )
        ) : person.courses.length ? (
          groups.map(([relation, title]) => {
            const courses = person.courses.filter((course) => course.relation === relation);
            return (
              courses.length > 0 && (
                <section key={relation} aria-label={title}>
                  <h3 className="font-bold">
                    {title} ({courses.length})
                  </h3>
                  <ul className="divide-y divide-line">
                    {courses.map((course) => (
                      <Course
                        key={course.slug}
                        course={course}
                        newTab={newTab}
                        onOpen={() => dialog.current?.close()}
                      />
                    ))}
                  </ul>
                </section>
              )
            );
          })
        ) : (
          <p className="text-center text-muted">Aucune formation à montrer.</p>
        )}
      </div>
    </dialog>
  );
}

export function ProfileProvider({ children }: { children: ReactNode }) {
  const [shown, setShown] = useState<Visit | null>(null);
  const visit = useCallback((next: Visit) => setShown(next), []);
  // Changer de page (retour du navigateur) referme le profil.
  const { pathname } = useLocation();
  useEffect(() => setShown(null), [pathname]);
  return (
    <ProfileContext.Provider value={visit}>
      {children}
      {shown && <ProfileDialog key={shown.userId} {...shown} onClose={() => setShown(null)} />}
    </ProfileContext.Provider>
  );
}
