import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CirclePause, CirclePlay, Trash2 } from 'lucide-react';
import { api } from '../lib/api';
import { invalidateContent } from '../pages/studio/hooks';
import { useConfirm } from './ConfirmDialog';
import { useToast } from './Toast';
import { Alert } from './ui';

export interface ManagedCourse {
  id: number;
  title: string;
  suspended: boolean;
  canReactivate: boolean;
}

/** Suspendre, réactiver et supprimer : réservé au créateur de la formation et à l'administrateur. */
export function CourseActions({
  course,
  onDeleted,
  className = '',
  buttonClass = 'btn btn-secondary btn-sm',
}: {
  course: ManagedCourse;
  onDeleted?: () => void | Promise<void>;
  className?: string;
  buttonClass?: string;
}) {
  const client = useQueryClient();
  const confirm = useConfirm();
  const notify = useToast();
  const action = useMutation({
    mutationFn: (kind: 'suspend' | 'reactivate' | 'delete') =>
      kind === 'delete'
        ? api<void>(`/studio/courses/${course.id}`, { method: 'DELETE' })
        : api<void>(`/studio/courses/${course.id}/${kind}`, { method: 'POST' }),
    onSuccess: async (_, kind) => {
      notify(
        kind === 'suspend'
          ? 'Formation suspendue.'
          : kind === 'reactivate'
            ? 'Formation réactivée.'
            : 'Formation placée dans la corbeille.',
      );
      if (kind === 'delete') {
        await onDeleted?.();
        client.removeQueries({ queryKey: ['studio', 'course', String(course.id)] });
      } else {
        await client.invalidateQueries({ queryKey: ['studio', 'course', String(course.id)] });
      }
      await invalidateContent(client);
    },
  });

  const suspend = async () => {
    const accepted = await confirm({
      title: 'Suspendre la formation ?',
      message: `« ${course.title} » sera retirée du catalogue et les apprenants n’y auront plus accès jusqu’à sa réactivation.`,
      confirmLabel: 'Suspendre',
      tone: 'pause',
    });
    if (accepted) action.mutate('suspend');
  };
  const remove = async () => {
    const accepted = await confirm({
      title: 'Supprimer la formation ?',
      message: `« ${course.title} » ira dans la corbeille : elle disparaît pour tout le monde, mais la progression et les certificats sont conservés.`,
      confirmLabel: 'Mettre à la corbeille',
    });
    if (accepted) action.mutate('delete');
  };

  return (
    <div className={`flex flex-wrap gap-2 ${className}`}>
      {course.suspended ? (
        <button
          type="button"
          className={buttonClass}
          disabled={!course.canReactivate || action.isPending}
          title={
            course.canReactivate ? undefined : 'Seul un administrateur peut lever cette suspension.'
          }
          onClick={() => action.mutate('reactivate')}
        >
          <CirclePlay className="size-4" aria-hidden /> Réactiver
        </button>
      ) : (
        <button type="button" className={buttonClass} disabled={action.isPending} onClick={suspend}>
          <CirclePause className="size-4" aria-hidden /> Suspendre
        </button>
      )}
      <button
        type="button"
        className="btn btn-danger btn-sm"
        disabled={action.isPending}
        onClick={remove}
      >
        <Trash2 className="size-4" aria-hidden /> Supprimer
      </button>
      {action.isError && (
        <div className="basis-full text-ink">
          <Alert>{action.error.message}</Alert>
        </div>
      )}
    </div>
  );
}

/** Formation dans la corbeille : restaurer, ou effacer si personne n'y est inscrit. */
export function TrashActions({
  course,
}: {
  course: { id: number; title: string; canRestore: boolean; enrollmentCount: number };
}) {
  const client = useQueryClient();
  const confirm = useConfirm();
  const notify = useToast();
  const action = useMutation({
    mutationFn: (kind: 'restore' | 'destroy') =>
      kind === 'restore'
        ? api<void>(`/studio/courses/${course.id}/restore`, { method: 'POST' })
        : api<void>(`/studio/courses/${course.id}/permanent`, { method: 'DELETE' }),
    onSuccess: async (_, kind) => {
      notify(kind === 'restore' ? 'Formation restaurée.' : 'Formation effacée définitivement.');
      await invalidateContent(client);
    },
  });
  const destroy = async () => {
    const accepted = await confirm({
      title: 'Effacer définitivement ?',
      message: `« ${course.title} » et tout son contenu seront effacés. Cette action est irréversible.`,
      confirmLabel: 'Effacer définitivement',
    });
    if (accepted) action.mutate('destroy');
  };

  if (!course.canRestore) {
    return <p className="text-sm text-muted">Supprimée par un administrateur.</p>;
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        className="btn btn-primary btn-sm"
        disabled={action.isPending}
        onClick={() => action.mutate('restore')}
      >
        Restaurer
      </button>
      <button
        type="button"
        className="btn btn-danger btn-sm"
        disabled={course.enrollmentCount > 0 || action.isPending}
        title={course.enrollmentCount ? 'Conservée à cause de ses inscrits.' : undefined}
        onClick={destroy}
      >
        Effacer définitivement
      </button>
      {action.isError && <Alert>{action.error.message}</Alert>}
    </div>
  );
}
