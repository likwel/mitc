/**
 * Test fait en salle de cours. Dans la salle, les réponses cochées et la correction sont
 * communes à tous ; hors de la salle, elles restent personnelles. Seul l'apprenant valide :
 * le résultat compte dans sa progression.
 */
import type { CallInfo, QuizResult, QuizShare } from '@formeo/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import type { Call } from '../components/CallRoom';
import { api } from './api';

type Answers = Record<string, number>;

export function useClassroomQuiz(info: CallInfo, call: Call, lessonId: number) {
  const learner = info.role === 'LEARNER';
  const inRoom = !!call.room;
  const control = !inRoom || !!call.me?.control;
  const [own, setOwn] = useState<Record<number, QuizShare>>({});
  /** Réponses cochées dont la confirmation n'est pas encore revenue. */
  const [asked, setAsked] = useState<{ lessonId: number; answers: Answers }>();
  const client = useQueryClient();

  const shared = call.state?.quizzes[lessonId];
  useEffect(() => setAsked(undefined), [shared]);

  const empty: QuizShare = { lessonId, answers: {}, result: null };
  const mine = own[lessonId] ?? empty;
  const room: QuizShare =
    asked?.lessonId === lessonId
      ? { lessonId, answers: asked.answers, result: null }
      : (shared ?? empty);
  const current = inRoom ? room : mine;

  // En entrant avec des réponses déjà cochées, on les montre si la salle n'en a pas.
  const latest = useRef({ own, call, control });
  latest.current = { own, call, control };
  useEffect(() => {
    if (!inRoom) return;
    const timer = window.setTimeout(() => {
      const { own, call, control } = latest.current;
      for (const quiz of Object.values(own)) {
        if (control && !quiz.result && !call.state?.quizzes[quiz.lessonId]) {
          void call.session.current?.quiz({ lessonId: quiz.lessonId, answers: quiz.answers });
        }
      }
    }, 500);
    return () => window.clearTimeout(timer);
  }, [inRoom]);

  const change = (answers: Answers) => {
    if (!inRoom) {
      setOwn((all) => ({ ...all, [lessonId]: { lessonId, answers, result: null } }));
      return;
    }
    if (!control) return;
    setAsked({ lessonId, answers });
    const keys = Object.keys(answers);
    const different = keys.filter((key) => answers[key] !== current.answers[key]);
    // Un seul clic : on n'envoie que lui, pour ne pas écraser celui d'une autre personne.
    const single =
      different.length === 1 && Object.keys(current.answers).every((key) => key in answers);
    void call.session.current?.quiz(
      single
        ? { lessonId, questionId: Number(different[0]), choiceId: answers[different[0]!]! }
        : { lessonId, answers },
    );
  };

  const submit = useMutation({
    mutationFn: async ({ lesson, answers }: { lesson: number; answers: Answers }) => {
      await call.session.current?.settled();
      return api<QuizResult>(`/calls/${info.enrollmentId}/lessons/${lesson}/quiz`, {
        method: 'POST',
        body: { answers },
      });
    },
    onSuccess: async (result, { lesson, answers }) => {
      setOwn((all) => ({ ...all, [lesson]: { lessonId: lesson, answers, result } }));
      // La validation compte aussi dans le lecteur et le suivi.
      await Promise.all(
        ['classroom', 'learn', 'lesson', 'enrollments', 'course'].map((key) =>
          client.invalidateQueries({ queryKey: [key] }),
        ),
      );
    },
  });

  const mineNow = submit.variables?.lesson === lessonId;
  return {
    learner,
    inRoom,
    control,
    quiz: current,
    change,
    submit: (answers: Answers) => submit.mutate({ lesson: lessonId, answers }),
    retry: () => submit.reset(),
    pending: submit.isPending && mineNow,
    error: mineNow ? submit.error?.message : undefined,
  };
}
