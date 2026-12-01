import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ChapterTimeAlert } from '../components/ChapterTimeAlert';
import { LessonFooter } from '../components/LessonFooter';

beforeAll(() => {
  // jsdom n'ouvre pas les fenêtres modales.
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
});
beforeEach(() => localStorage.clear());
afterEach(cleanup);

const chapter = { id: 3, title: 'SQL', minutes: 60 };
const alert = (seconds: number, quit = vi.fn()) => (
  <ChapterTimeAlert enrollmentId={7} chapter={chapter} seconds={seconds} onQuit={quit} />
);

describe('temps estimé d’un chapitre', () => {
  it('n’alerte qu’une fois la durée atteinte, puis laisse continuer', () => {
    const quit = vi.fn();
    const view = render(alert(3599, quit));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    view.rerender(alert(3600, quit));
    expect(screen.getByRole('alertdialog').textContent).toContain('« SQL »');
    fireEvent.click(screen.getByRole('button', { name: 'Continuer le chapitre' }));
    view.rerender(alert(3700, quit));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(quit).not.toHaveBeenCalled();
    // Au retour sur la page, la réponse est retenue.
    view.unmount();
    render(alert(4000, quit));
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('permet de quitter le chapitre', () => {
    const quit = vi.fn();
    render(alert(7200, quit));
    fireEvent.click(screen.getByRole('button', { name: 'Quitter le chapitre' }));
    expect(quit).toHaveBeenCalledOnce();
  });
});

const footer = (props: Partial<Parameters<typeof LessonFooter>[0]>, onNext = vi.fn()) =>
  render(
    <LessonFooter
      completed={false}
      isQuiz={false}
      endsChapter={false}
      hasNext
      learner
      pending={false}
      onNext={onNext}
      {...props}
    />,
  );
const button = () => screen.getByRole('button') as HTMLButtonElement;

describe('fin de leçon en salle de cours', () => {
  it('propose de terminer puis de passer à la suite', () => {
    const next = vi.fn();
    footer({}, next);
    expect(button().textContent?.trim()).toBe('Terminer et suivant');
    fireEvent.click(button());
    expect(next).toHaveBeenCalledOnce();
    cleanup();
    footer({ endsChapter: true });
    expect(button().textContent?.trim()).toBe('Terminer le chapitre et suivant');
    cleanup();
    footer({ completed: true });
    expect(button().textContent?.trim()).toBe('Suivant');
  });

  it('laisse le formateur terminer la leçon comme l’apprenant', () => {
    const next = vi.fn();
    footer({ learner: false }, next);
    expect(button().textContent?.trim()).toBe('Terminer et suivant');
    fireEvent.click(button());
    expect(next).toHaveBeenCalledOnce();
    cleanup();
    footer({ learner: false, hasNext: false });
    expect(button().textContent?.trim()).toBe('Terminer la formation');
    expect(button().disabled).toBe(false);
  });

  it('exige le test réussi de l’apprenant, sans bloquer le formateur', () => {
    footer({ isQuiz: true, endsChapter: true });
    expect(button().disabled).toBe(true);
    expect(screen.getByText(/Le test doit être réussi/)).toBeTruthy();
    cleanup();
    footer({ isQuiz: true, endsChapter: true, learner: false });
    expect(button().disabled).toBe(false);
    // Il passe à la suite sans valider le test.
    expect(button().textContent?.trim()).toBe('Chapitre suivant');
    cleanup();
    footer({ isQuiz: true, hasNext: false, learner: false });
    expect(button().disabled).toBe(true);
  });

  it('s’arrête à la dernière leçon', () => {
    footer({ hasNext: false });
    expect(button().textContent?.trim()).toBe('Terminer la formation');
    cleanup();
    footer({ hasNext: false, completed: true });
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByText('Dernière leçon terminée')).toBeTruthy();
  });
});
