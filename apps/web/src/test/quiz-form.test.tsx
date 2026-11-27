import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { QuizForm } from '../components/QuizForm';

const questions = [1, 2].map((id) => ({
  id,
  prompt: `Question ${id}`,
  choices: [
    { id: id * 10, label: `Oui ${id}` },
    { id: id * 10 + 1, label: `Non ${id}` },
  ],
}));

describe('QuizForm', () => {
  it('n’envoie les réponses que lorsque tout est rempli', async () => {
    const onSubmit = vi.fn();
    const user = userEvent.setup();
    render(
      <QuizForm
        questions={questions}
        bestScore={null}
        result={undefined}
        pending={false}
        error={undefined}
        onSubmit={onSubmit}
        onRetry={() => {}}
      />,
    );
    const button = screen.getByRole<HTMLButtonElement>('button', { name: 'Valider mes réponses' });

    await user.click(screen.getByLabelText('Oui 1'));
    expect(button.disabled).toBe(true);
    await user.click(screen.getByLabelText('Non 2'));
    await user.click(button);

    expect(onSubmit).toHaveBeenCalledExactlyOnceWith({ 1: 10, 2: 21 });
  });
});
