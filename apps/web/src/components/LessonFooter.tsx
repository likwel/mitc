import { ArrowRight, Check, CircleCheck } from 'lucide-react';

/**
 * Fin d'une leçon en salle de cours : « Terminer et suivant ». L'apprenant comme son formateur
 * valident la leçon ; un test, lui, doit d'abord être réussi par l'apprenant.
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
  // Le formateur passe un test non réussi sans le valider.
  const passes = completed || (needsQuiz && !learner);
  const label = !hasNext
    ? 'Terminer la formation'
    : passes
      ? endsChapter
        ? 'Chapitre suivant'
        : 'Suivant'
      : endsChapter
        ? 'Terminer le chapitre et suivant'
        : 'Terminer et suivant';
  const Icon = hasNext ? ArrowRight : Check;
  // Rien à faire de plus après la dernière leçon validée.
  const done = completed && !hasNext;
  const blocked = locked || (needsQuiz && (learner || !hasNext));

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
