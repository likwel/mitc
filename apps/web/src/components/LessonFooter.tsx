import { ArrowRight, Check, CircleCheck } from 'lucide-react';

/**
 * Fin d'une leçon en salle de cours : « Terminer et suivant ». Les deux participants voient
 * le même bouton ; seul l'apprenant valide sa progression.
 */
export function LessonFooter({
  completed,
  isQuiz,
  endsChapter,
  hasNext,
  learner,
  pending,
  error,
  locked = false,
  onNext,
}: {
  completed: boolean;
  isQuiz: boolean;
  /** Dernière leçon de son chapitre. */
  endsChapter: boolean;
  /** Faux sur la dernière leçon de la formation. */
  hasNext: boolean;
  learner: boolean;
  pending: boolean;
  error?: string;
  /** Sans la main en salle de cours : le bouton se regarde. */
  locked?: boolean;
  onNext: () => void;
}) {
  const needsQuiz = isQuiz && !completed;
  const label = !hasNext
    ? 'Terminer la formation'
    : completed
      ? endsChapter
        ? 'Chapitre suivant'
        : 'Suivant'
      : endsChapter
        ? 'Terminer le chapitre et suivant'
        : 'Terminer et suivant';
  const Icon = hasNext ? ArrowRight : Check;
  // Rien à faire de plus après la dernière leçon validée.
  const done = completed && !hasNext;
  // Le formateur ne valide rien : il peut seulement passer à la suite.
  const blocked = locked || (learner ? needsQuiz : !hasNext);

  return (
    <footer className="flex flex-col items-center gap-3 border-t border-line pt-6">
      {/* Lignes toujours réservées : la page garde la même hauteur chez tout le monde. */}
      <p
        aria-hidden={!completed}
        className={`inline-flex items-center gap-2 font-semibold text-emerald-700 ${completed ? '' : 'invisible'}`}
      >
        <CircleCheck className="size-5" aria-hidden />
        {done ? 'Dernière leçon terminée' : 'Leçon terminée'}
      </p>
      <div className="flex min-h-14 items-center">
        {!done && (
          <button
            type="button"
            className="btn btn-primary btn-lg"
            disabled={pending || blocked}
            onClick={onNext}
          >
            {label} <Icon className="size-5" aria-hidden />
          </button>
        )}
      </div>
      <p
        aria-hidden={!needsQuiz}
        className={`text-center text-sm text-muted ${needsQuiz ? '' : 'invisible'}`}
      >
        Le test doit être réussi pour terminer cette leçon.
      </p>
      {error && (
        <p role="alert" className="text-sm font-semibold text-red-700">
          {error}
        </p>
      )}
    </footer>
  );
}
