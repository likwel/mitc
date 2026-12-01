import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CallChat } from '../components/CallChat';
import type { Call } from '../components/CallRoom';

afterEach(cleanup);

const message = (id: number, from: number, text: string) => ({
  id,
  from,
  name: from === 1 ? 'Njara' : 'Fanja',
  role: from === 1 ? 'INSTRUCTOR' : 'LEARNER',
  text,
  sentAt: '2026-11-30T09:00:00.000Z',
});

const typed = vi.fn();
const stopTyping = vi.fn();
const call = (chat: object[], send = vi.fn(() => Promise.resolve()), writers: string[] = []) =>
  ({
    state: { chat, typing: writers.map((name, userId) => ({ userId, name })) },
    room: { self: 2 },
    session: { current: { chat: send, typed, stopTyping } },
  }) as unknown as Call;

describe('discussion de la séance', () => {
  it('compte les messages non lus des autres, puis les montre', () => {
    const { rerender } = render(<CallChat call={call([])} />);
    expect(screen.getByRole('button', { name: 'Discussion' })).toBeTruthy();

    const chat = [message(1, 1, 'Bonjour à tous'), message(2, 2, 'Bonjour')];
    rerender(<CallChat call={call(chat)} />);
    fireEvent.click(screen.getByRole('button', { name: 'Discussion, 1 nouveau message' }));
    const log = screen.getByRole('log').textContent;
    expect(log).toMatch(/Njara · Formateur.*Bonjour à tous/);
    expect(log).toMatch(/Vous/);

    fireEvent.click(screen.getByRole('button', { name: 'Fermer' }));
    expect(screen.getByRole('button', { name: 'Discussion' })).toBeTruthy();
  });

  it('envoie le message sans espaces inutiles et vide le champ', () => {
    const send = vi.fn(() => Promise.resolve());
    render(<CallChat call={call([], send)} />);
    fireEvent.click(screen.getByRole('button', { name: 'Discussion' }));
    const input = screen.getByRole<HTMLInputElement>('textbox', { name: 'Votre message' });
    const button = screen.getByRole<HTMLButtonElement>('button', { name: 'Envoyer' });
    fireEvent.change(input, { target: { value: '   ' } });
    expect(button.disabled).toBe(true);
    fireEvent.change(input, { target: { value: '  J’ai une question  ' } });
    fireEvent.click(button);
    expect(send).toHaveBeenCalledWith('J’ai une question');
    expect(input.value).toBe('');
  });

  it('signale ma saisie, et la fin quand le panneau se ferme', () => {
    typed.mockClear();
    stopTyping.mockClear();
    render(<CallChat call={call([])} />);
    fireEvent.click(screen.getByRole('button', { name: 'Discussion' }));
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Bon' } });
    expect(typed).toHaveBeenCalledWith('Bon');
    fireEvent.click(screen.getByRole('button', { name: 'Fermer' }));
    expect(stopTyping).toHaveBeenCalled();
  });

  it('montre qui est en train d’écrire, panneau fermé ou ouvert', () => {
    const writing = (...names: string[]) => <CallChat call={call([], undefined, names)} />;
    const said = () => screen.getByRole('status').textContent;
    const { rerender } = render(writing());
    expect(said()).toBe('');
    rerender(writing('Njara'));
    expect(said()).toBe('Njara est en train d’écrire…');
    fireEvent.click(screen.getByRole('button', { name: 'Discussion' }));
    rerender(writing('Njara', 'Toky'));
    expect(said()).toBe('Njara et Toky sont en train d’écrire…');
    rerender(writing('Njara', 'Toky', 'Aina'));
    expect(said()).toBe('Plusieurs personnes sont en train d’écrire…');
    rerender(writing());
    expect(said()).toBe('');
  });

  it('rend le texte quand l’envoi échoue', async () => {
    const send = vi.fn(() => Promise.reject(new Error('Rejoignez d’abord l’appel.')));
    render(<CallChat call={call([], send)} />);
    fireEvent.click(screen.getByRole('button', { name: 'Discussion' }));
    const input = screen.getByRole<HTMLInputElement>('textbox', { name: 'Votre message' });
    fireEvent.change(input, { target: { value: 'Allô ?' } });
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Envoyer' })));
    expect(input.value).toBe('Allô ?');
    expect(screen.getByRole('alert').textContent).toMatch(/Rejoignez d’abord/);
  });

  it('s’efface avec la séance', () => {
    const { rerender } = render(<CallChat call={call([message(1, 1, 'Au revoir')])} />);
    fireEvent.click(screen.getByRole('button', { name: /^Discussion/ }));
    rerender(<CallChat call={call([])} />);
    expect(screen.getByRole('log').textContent).toBe('Aucun message pour l’instant.');
  });
});
