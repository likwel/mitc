import { QUIZ_PASS_SCORE, type QuizQuestion, type SharedQuizResult } from '@formeo/shared';
import { Check, CircleCheck, CircleX, RotateCcw } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { prefersReducedMotion } from './motion';
import { Alert, ProgressBar, ProgressRing } from './ui';

export function QuizForm({
  questions,
  bestScore,
  result,
  pending,
  error,
  onSubmit,
  onRetry,
  shared,
  readOnly = false,
  canSubmit = true,
  followResult = true,
}: {
  questions: QuizQuestion[];
  bestScore: number | null;
  result: SharedQuizResult | undefined;
  pending: boolean;
  error: string | undefined;
  onSubmit: (answers: Record<string, number>) => void;
  onRetry: () => void;
  /** Réponses tenues par la page, pour les montrer à une autre personne. */
  shared?: {
    answers: Record<string, number>;
    onChange: (answers: Record<string, number>) => void;
  };
  /** On regarde les réponses sans pouvoir les changer. */
  readOnly?: boolean;
  /** Faux : on peut cocher, mais la validation revient à quelqu'un d'autre. */
  canSubmit?: boolean;
  /** Faire défiler jusqu'au score après la correction. */
  followResult?: boolean;
}) {
  const [own, setOwn] = useState<Record<string, number>>({});
  const answers = shared?.answers ?? own;
  const setAnswers = shared?.onChange ?? setOwn;
  const answered = questions.filter((q) => answers[q.id] !== undefined).length;
  const complete = answered === questions.length;
  const score = useRef<HTMLDivElement>(null);

  // Le score s'affiche en bas : on y amène la personne.
  useEffect(() => {
    if (!result || !followResult) return;
    score.current?.scrollIntoView?.({
      behavior: prefersReducedMotion() ? 'auto' : 'smooth',
      block: 'center',
    });
  }, [result, followResult]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (complete) onSubmit(answers);
  };
  const retry = () => {
    // Les bonnes réponses restent cochées : il ne reste qu'à revoir les autres.
    const good = result?.corrections.filter((correction) => correction.correct) ?? [];
    setAnswers(
      Object.fromEntries(
        good.map(({ questionId }) => [String(questionId), answers[String(questionId)]!]),
      ),
    );
    onRetry();
  };

  return (
    <form onSubmit={submit} className="space-y-5">
      {bestScore !== null && !result && <p className="chip">Meilleur score : {bestScore} %</p>}
      {!result && (
        <div>
          <p className="mb-1.5 text-sm font-semibold text-muted">
            {answered} sur {questions.length} réponses données
          </p>
          <ProgressBar
            percent={Math.round((answered / questions.length) * 100)}
            label="Réponses données"
          />
        </div>
      )}
      {questions.map((question, index) => {
        const correction = result?.corrections.find((c) => c.questionId === question.id);
        return (
          <fieldset
            key={question.id}
            className={`card p-5 transition-colors duration-500 ${correction ? (correction.correct ? 'border-emerald-300' : 'border-red-300') : ''}`}
            disabled={!!result || pending || readOnly}
          >
            <legend className="sr-only">Question {index + 1}</legend>
            <p className="mb-4 flex gap-3 text-lg font-bold">
              <span
                aria-hidden
                className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-brand-100 text-base text-brand-700"
              >
                {index + 1}
              </span>
              {question.prompt}
            </p>
            <div className="space-y-2.5">
              {question.choices.map((choice) => (
                <label
                  key={choice.id}
                  className={`group flex cursor-pointer items-center gap-3 rounded-xl border-2 p-3.5 transition-all duration-200 has-checked:border-brand-500 has-checked:bg-brand-50 has-focus-visible:outline-2 has-disabled:cursor-default ${correction?.correctChoiceId === choice.id ? '!border-emerald-500 !bg-emerald-50' : 'border-line not-has-disabled:hover:translate-x-1 not-has-disabled:hover:border-brand-300'}`}
                >
                  <input
                    type="radio"
                    name={`question-${question.id}`}
                    className="peer sr-only"
                    checked={answers[question.id] === choice.id}
                    onChange={() => setAnswers({ ...answers, [question.id]: choice.id })}
                  />
                  <span
                    aria-hidden
                    className="flex size-6 shrink-0 items-center justify-center rounded-full border-2 border-brand-300 text-transparent transition-all duration-300 ease-spring peer-checked:scale-110 peer-checked:border-brand-600 peer-checked:bg-brand-600 peer-checked:text-white"
                  >
                    <Check className="size-3.5" strokeWidth={3.5} />
                  </span>
                  {choice.label}
                </label>
              ))}
            </div>
            {correction && (
              <p
                className={`mt-4 flex animate-slide-down gap-2 rounded-xl p-3 ${correction.correct ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-800'}`}
              >
                {correction.correct ? (
                  <CircleCheck className="mt-0.5 size-5 shrink-0" aria-hidden />
                ) : (
                  <CircleX className="mt-0.5 size-5 shrink-0" aria-hidden />
                )}
                <span>
                  <strong>{correction.correct ? 'Bonne réponse.' : 'Réponse incorrecte.'}</strong>{' '}
                  {correction.explanation}
                </span>
              </p>
            )}
          </fieldset>
        );
      })}

      {error && <Alert>{error}</Alert>}
      {result ? (
        <div
          ref={score}
          role="status"
          className={`card flex animate-pop flex-col items-center gap-3 p-8 text-center ${result.passed ? 'border-emerald-300 bg-emerald-50' : 'border-red-200 bg-red-50'}`}
        >
          <ProgressRing
            percent={result.score}
            label="Score"
            tone={result.passed ? 'success' : 'danger'}
            className="size-28 text-2xl"
          />
          <p className="text-2xl font-extrabold">{result.passed ? 'Quiz réussi !' : 'Presque !'}</p>
          <p className="text-muted">
            {result.passed
              ? 'La leçon est validée.'
              : `Il faut ${QUIZ_PASS_SCORE} % pour valider. Relisez la leçon et réessayez.`}
          </p>
          <button
            type="button"
            className={`btn ${result.passed ? 'btn-secondary' : 'btn-primary'}`}
            disabled={readOnly}
            onClick={retry}
          >
            <RotateCcw className="size-4" aria-hidden /> Recommencer le quiz
          </button>
        </div>
      ) : (
        <button
          type="submit"
          className="btn btn-primary btn-lg w-full sm:w-auto"
          disabled={!complete || pending || readOnly || !canSubmit}
        >
          {pending ? 'Correction…' : 'Valider mes réponses'}
        </button>
      )}
    </form>
  );
}
