import type { Learner, LearnerList } from '@formeo/shared';
import { useQuery } from '@tanstack/react-query';
import { Video } from 'lucide-react';
import { Link } from 'react-router';
import {
  Avatar,
  EmptyState,
  ErrorState,
  PageBanner,
  ProgressBar,
  Spinner,
} from '../../components/ui';
import { api } from '../../lib/api';
import { formatClock, formatDate, formatTime, formatWorked, plural } from '../../lib/format';
import { useTitle } from '../../lib/hooks';
import { useElapsed } from '../../lib/timesheet';

function Row({
  learner,
  serverNow,
  receivedAt,
}: {
  learner: Learner;
  serverNow: string;
  receivedAt: number;
}) {
  const seconds = useElapsed(learner.sessionStartedAt ?? undefined, serverNow, receivedAt);
  return (
    <li className="card flex flex-wrap items-center gap-x-5 gap-y-3 p-4">
      <Avatar name={learner.learnerName} />
      <div className="min-w-52 flex-1">
        <p className="font-bold">{learner.learnerName}</p>
        <Link
          to={`/formations/${learner.courseSlug}`}
          className="text-sm text-muted hover:underline"
        >
          {learner.courseTitle}
        </Link>
      </div>
      <div className="w-44">
        {learner.sessionStartedAt ? (
          <span className="chip !bg-emerald-100 !text-emerald-800">
            <span aria-hidden className="size-2 animate-pulse rounded-full bg-emerald-600" />
            En séance
            <span className="font-mono tabular-nums">{formatClock(seconds)}</span>
          </span>
        ) : (
          <span className="text-sm text-muted">
            {learner.lastSeenAt
              ? `Vu le ${formatDate(learner.lastSeenAt)} à ${formatTime(learner.lastSeenAt)}`
              : 'Pas encore commencé'}
          </span>
        )}
        <p className="text-sm text-muted">Temps total : {formatWorked(learner.totalSeconds)}</p>
      </div>
      <div className="w-36">
        <ProgressBar percent={learner.percent} label={`Progression de ${learner.learnerName}`} />
        <p className="text-sm text-muted">{learner.percent} % terminé</p>
      </div>
      {learner.canCall && (
        <Link to={`/visio/${learner.enrollmentId}`} className="btn btn-secondary">
          <Video className="size-4" aria-hidden /> Visio
        </Link>
      )}
    </li>
  );
}

export function LearnersPage() {
  useTitle('Mes apprenants');
  const query = useQuery({
    queryKey: ['learners'],
    queryFn: () => api<LearnerList>('/learners'),
    refetchInterval: 8_000,
  });
  if (query.isPending) return <Spinner />;
  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  const { items, serverNow } = query.data;
  const active = items.filter((learner) => learner.sessionStartedAt).length;

  return (
    <>
      <PageBanner
        title="Mes apprenants"
        subtitle={`${plural(items.length, 'inscription')} · ${active} en séance`}
      />
      <div className="container-page max-w-5xl py-8">
        {items.length ? (
          <ul className="space-y-3">
            {items.map((learner) => (
              <Row
                key={learner.enrollmentId}
                learner={learner}
                serverNow={serverNow}
                receivedAt={query.dataUpdatedAt}
              />
            ))}
          </ul>
        ) : (
          <EmptyState title="Aucun apprenant inscrit pour l’instant" />
        )}
      </div>
    </>
  );
}
