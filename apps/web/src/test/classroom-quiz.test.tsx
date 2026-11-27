import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { QuizForm } from '../components/QuizForm';

afterEach(cleanup);

const questions = [
  {
    id: 7,
    prompt: 'Quel langage structure une page ?',
    choices: [
      { id: 70, label: 'HTML' },
      { id: 71, label: 'CSS' },
    ],
  },
];
const nothing = () => {};

describe('test partagé en salle de cours', () => {
  it('transmet les réponses de l’apprenant au parent', () => {
    const change = vi.fn();
    render(
      <QuizForm
        questions={questions}
        bestScore={null}
        result={undefined}
        pending={false}
        error={undefined}
        shared={{ answers: {}, onChange: change }}
        onSubmit={nothing}
        onRetry={nothing}
      />,
    );
    fireEvent.click(screen.getByLabelText('HTML'));
    expect(change).toHaveBeenCalledWith({ 7: 70 });
  });

  it('montre au formateur les réponses reçues, sans lui permettre d’y toucher', () => {
    render(
      <QuizForm
        questions={questions}
        bestScore={null}
        result={undefined}
        pending={false}
        error={undefined}
        shared={{ answers: { 7: 71 }, onChange: nothing }}
        readOnly
        onSubmit={nothing}
        onRetry={nothing}
      />,
    );
    expect((screen.getByLabelText('CSS') as HTMLInputElement).checked).toBe(true);
    expect((screen.getByRole('group') as HTMLFieldSetElement).disabled).toBe(true);
    const submit = screen.getByRole('button', { name: 'Valider mes réponses' });
    expect((submit as HTMLButtonElement).disabled).toBe(true);
  });
});
