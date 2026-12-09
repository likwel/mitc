import { formatAmount, paymentStatus, type Learner, type LearnerList } from '@formeo/shared';
import { useQuery } from '@tanstack/react-query';
import { Banknote, ChartColumn, Video } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { LearnerAccount } from '../../components/LearnerAccount';
import { ProfileButton } from '../../components/Profile';
import { PaymentBadge, PaymentsDialog } from '../../components/PaymentsDialog';
import {
  Avatar,
  EmptyState,
  ErrorState,
  PageBanner,
  ProgressBar,
  SegmentedTabs,
  Spinner,
} from '../../components/ui';
import { TimingButton } from '../../components/TimingDetails';
import { api } from '../../lib/api';
import { formatClock, formatDate, formatSpent, formatTime, plural } from '../../lib/format';
import { useMe, useTitle } from '../../lib/hooks';
import { useElapsed } from '../../lib/timesheet';

function Row({
  learner,
  serverNow,
  receivedAt,
  onPayments,
}: {
  onPayments: () => void;
  learner: Learner;
  serverNow: string;
  receivedAt: number;
}) {
  const seconds = useElapsed(learner.sessionStartedAt ?? undefined, serverNow, receivedAt);
  const admin = useMe().data?.role === 'ADMIN';
  return (
    <li className="card flex flex-wrap items-center gap-x-5 gap-y-3 p-4">
      <ProfileButton userId={learner.userId} name={learner.learnerName} className="rounded-full">
        <Avatar name={learner.learnerName} src={learner.avatarUrl} />
      </ProfileButton>
      <div className="min-w-52 flex-1">
        <p className="font-bold">
          <ProfileButton userId={learner.userId} name={learner.learnerName}>
            {learner.learnerName}
          </ProfileButton>
        </p>
        <Link
          to={`/formations/${learner.courseSlug}`}
          className="text-sm text-muted hover:underline"
        >
          {learner.courseTitle}
        </Link>
      </div>
      <div className="w-56">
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
        <p className="text-sm text-muted">Temps écoulé : {formatSpent(learner.totalSeconds)}</p>
        {learner.finalSeconds !== null && (
          <p className="text-sm font-bold">Temps final : {formatSpent(learner.finalSeconds)}</p>
        )}
      </div>
      <div className="w-56 space-y-1">
        <PaymentBadge billing={learner.billing} />
        <LearnerAccount billing={learner.billing} />
      </div>
      <div className="w-36">
        <ProgressBar percent={learner.percent} label={`Progression de ${learner.learnerName}`} />
        <p className="text-sm text-muted">{learner.percent} % terminé</p>
      </div>
      <div className="ml-auto flex flex-wrap items-center gap-2">
        <button type="button" className="btn btn-secondary" onClick={onPayments}>
          <Banknote className="size-4" aria-hidden /> Paiements
        </button>
        <TimingButton
          path={`/learners/${learner.enrollmentId}/timing`}
          title={`${learner.learnerName} · ${learner.courseTitle}`}
          className="btn btn-ghost"
          sessionsPath={admin ? `/learners/${learner.enrollmentId}/sessions` : undefined}
        />
        {learner.canCall && (
          <Link to={`/visio/${learner.enrollmentId}`} className="btn btn-secondary">
            <Video className="size-4" aria-hidden /> Visio
          </Link>
        )}
      </div>
    </li>
  );
}

type Filter = 'all' | 'late' | 'open';

export function LearnersPage() {
  useTitle('Mes apprenants');
  const [filter, setFilter] = useState<Filter>('all');
  // La fenêtre vit au niveau de la page : un règlement peut sortir la ligne du filtre.
  const [account, setAccount] = useState<Learner | null>(null);
  const query = useQuery({
    queryKey: ['learners'],
    queryFn: () => api<LearnerList>('/learners'),
    refetchInterval: 8_000,
  });
  if (query.isPending) return <Spinner />;
  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  const { items, serverNow } = query.data;
  const active = items.filter((learner) => learner.sessionStartedAt).length;
  const matching = (filter: Filter) =>
    items.filter((learner) => {
      const status = paymentStatus(learner.billing);
      if (filter === 'late') return status === 'LATE';
      return filter === 'all' || status === 'LATE' || status === 'OPEN';
    });
  const shown = matching(filter);
  const lateAr = items.reduce((total, learner) => total + (learner.billing.lateAr ?? 0), 0);

  return (
    <>
      <PageBanner
        title="Mes apprenants"
        subtitle={`${plural(items.length, 'inscription')} · ${active} en séance`}
      />
      <div className="container-page max-w-6xl py-8">
        {items.length > 0 && (
          <div className="card mb-4 flex flex-wrap items-center justify-between gap-3 p-4">
            <SegmentedTabs
              label="Paiement"
              value={filter}
              options={[
                { value: 'all', label: `Tous (${items.length})` },
                { value: 'late', label: `Impayés (${matching('late').length})` },
                { value: 'open', label: `Non soldés (${matching('open').length})` },
              ]}
              onChange={setFilter}
            />
            <Link to="/studio/reglements" className="btn btn-secondary btn-sm">
              <ChartColumn className="size-4" aria-hidden /> Tableau de bord des règlements
            </Link>
            <p>
              <span className="text-muted">Impayé à ce jour : </span>
              <strong className={lateAr ? 'text-red-700' : ''}>{formatAmount(lateAr)}</strong>
            </p>
          </div>
        )}
        {items.length && !shown.length ? (
          <EmptyState title="Personne dans cette liste" />
        ) : items.length ? (
          <ul className="space-y-3">
            {shown.map((learner) => (
              <Row
                key={learner.enrollmentId}
                learner={learner}
                serverNow={serverNow}
                receivedAt={query.dataUpdatedAt}
                onPayments={() => setAccount(learner)}
              />
            ))}
          </ul>
        ) : (
          <EmptyState title="Aucun apprenant inscrit pour l’instant" />
        )}
      </div>
      {account && (
        <PaymentsDialog
          path={`/learners/${account.enrollmentId}/payments`}
          title={`${account.learnerName} · ${account.courseTitle}`}
          canRecord
          onClose={() => setAccount(null)}
        />
      )}
    </>
  );
}
