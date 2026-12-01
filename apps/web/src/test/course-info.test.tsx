import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ClassroomBar } from '../components/ClassroomBar';
import { CloseInfoButton, OpenInfoTab } from '../components/CourseInfoToggle';
import { ToastProvider } from '../components/Toast';
import type { Call } from '../components/CallRoom';
import { useCourseInfo } from '../lib/course-info';

afterEach(() => {
  cleanup();
  localStorage.clear();
});

function Page() {
  const info = useCourseInfo();
  return info.open ? (
    <div>
      <p>Informations du cours</p>
      <CloseInfoButton info={info} />
    </div>
  ) : (
    <OpenInfoTab info={info} />
  );
}

const close = () =>
  fireEvent.click(screen.getByRole('button', { name: 'Masquer les informations' }));

describe('informations fermables au-dessus de la leçon', () => {
  const open = () =>
    fireEvent.click(screen.getByRole('button', { name: 'Afficher les informations' }));

  it('sont cachées par défaut dans le lecteur, même si un ancien réglage les ouvrait', () => {
    // Réglage mémorisé du temps où elles s'affichaient d'office.
    localStorage.setItem('formeo:informations-du-cours', 'open');
    render(<Page />);
    expect(screen.queryByText('Informations du cours')).toBeNull();
    expect(document.activeElement).toBe(document.body);
  });

  it('s’ouvrent, se referment, et le focus suit le bouton', () => {
    render(<Page />);
    open();
    expect(screen.getByText('Informations du cours')).toBeTruthy();
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Masquer les informations');
    close();
    expect(screen.queryByText('Informations du cours')).toBeNull();
    const tab = screen.getByRole('button', { name: 'Afficher les informations' });
    expect(document.activeElement).toBe(tab);
  });

  it('sont repliées par défaut en salle de cours, et le choix y reste distinct', () => {
    const Live = () => <p>{useCourseInfo('live').open ? 'ouvert' : 'fermé'}</p>;
    render(<Live />);
    expect(screen.getByText('fermé')).toBeTruthy();
    cleanup();
    // Fermer ou ouvrir dans le lecteur ne change rien à la salle.
    localStorage.setItem('formeo:informations-lecteur', 'open');
    render(<Live />);
    expect(screen.getByText('fermé')).toBeTruthy();
    cleanup();
    localStorage.setItem('formeo:informations-salle', 'open');
    render(<Live />);
    expect(screen.getByText('ouvert')).toBeTruthy();
  });

  it('gardent à la visite suivante le choix fait, sans prendre le focus', () => {
    render(<Page />);
    open();
    cleanup();
    render(<Page />);
    expect(screen.getByText('Informations du cours')).toBeTruthy();
    expect(document.activeElement).toBe(document.body);
  });
});

/** Un appel réduit à ce que la barre de la salle lit. */
const call = (patch: object) =>
  ({ room: null, me: null, session: { current: null }, state: null, ...patch }) as unknown as Call;

const person = (userId: number, role: string, control: boolean) => ({
  userId,
  name: `Personne ${userId}`,
  role,
  control,
  requesting: false,
  wants: null,
  avatarUrl: null,
  video: true,
  audio: true,
});

const bar = (value: Call) =>
  render(
    <ToastProvider>
      <ClassroomBar call={value} peerName="Équipe" quiet />
    </ToastProvider>,
  );

describe('barre de la salle, informations fermées', () => {
  it('disparaît quand elle ne fait qu’informer', () => {
    bar(call({}));
    expect(screen.queryByText(/Rejoignez la visio/)).toBeNull();
  });

  it('reste pour lever la main', () => {
    const me = person(2, 'LEARNER', false);
    const room = {
      self: 2,
      group: true,
      waiting: [],
      participants: [person(1, 'INSTRUCTOR', true), me],
    };
    bar(call({ room, me }));
    expect(screen.getByRole('button', { name: 'Lever la main' })).toBeTruthy();
  });

  it('à deux, montre au formateur la main levée avec « Vu »', () => {
    const me = person(1, 'INSTRUCTOR', true);
    const learner = { ...person(2, 'LEARNER', true), requesting: true };
    const room = { self: 1, group: false, waiting: [], participants: [me, learner] };
    const decide = vi.fn(() => Promise.resolve());
    bar(call({ room, me, session: { current: { decide } } }));
    expect(screen.getByText('Personne 2').parentElement!.textContent).toMatch(/lève la main/);
    fireEvent.click(screen.getByRole('button', { name: 'Vu' }));
    expect(decide).toHaveBeenCalledWith(2, 'refuse');
  });

  it('reste pour signaler l’attente de l’accord du formateur', () => {
    bar(call({ state: { status: 'lobby' } }));
    expect(screen.getByText(/En attente du formateur/)).toBeTruthy();
  });
});
