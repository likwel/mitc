import type { CallInfo } from '@formeo/shared';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { CallPanel, type Call } from '../components/CallRoom';
import { ToastProvider } from '../components/Toast';

beforeAll(() => {
  // jsdom ne connaît pas les flux vidéo.
  Object.defineProperty(HTMLMediaElement.prototype, 'srcObject', {
    configurable: true,
    set: () => {},
  });
});
afterEach(cleanup);

const person = (userId: number, name: string, patch = {}) => ({
  userId,
  name,
  avatarUrl: null,
  role: userId === 1 ? 'INSTRUCTOR' : 'LEARNER',
  control: true,
  requesting: false,
  wants: null,
  video: true,
  audio: true,
  ...patch,
});

function panel(other: object, mine: object) {
  const me = person(2, 'Fanja Andrianjafy');
  const call = {
    live: true,
    state: {
      status: 'connected',
      local: undefined,
      streams: { 1: {} },
      camera: true,
      hasCamera: true,
      microphone: true,
      hasMicrophone: true,
      sharing: false,
      notice: null,
      ...mine,
    },
    room: { self: 2, group: false, waiting: [], participants: [person(1, 'Njara', other), me] },
    me,
    session: { current: null },
    join: () => {},
  } as unknown as Call;
  render(
    <ToastProvider>
      <CallPanel info={{ peerName: 'Njara' } as CallInfo} call={call} />
    </ToastProvider>,
  );
}

describe('aperçu quand l’image manque', () => {
  it('montre la vidéo quand les caméras sont ouvertes', () => {
    panel({}, {});
    expect(screen.queryByRole('img', { name: /Caméra|caméra/ })).toBeNull();
    expect(screen.getByLabelText('Vidéo de Njara').className).not.toContain('invisible');
  });

  it('remplace l’image coupée de l’autre par sa photo, et signale son micro', () => {
    panel({ video: false, audio: false }, {});
    expect(screen.getByRole('img', { name: 'Njara : Caméra désactivée' }).textContent).toMatch(
      /Njara/,
    );
    expect(screen.getByRole('img', { name: 'Micro de Njara coupé' })).toBeTruthy();
    // La vidéo reste en place : elle reprendra dès le retour de l’image.
    expect(screen.getByLabelText('Vidéo de Njara').className).toContain('invisible');
  });

  it('fait de même pour ma caméra coupée ou inaccessible', () => {
    panel({}, { camera: false });
    expect(
      screen.getByRole('img', { name: 'Fanja Andrianjafy : Votre caméra est désactivée' }),
    ).toBeTruthy();
    cleanup();
    panel({}, { hasCamera: false, camera: false });
    expect(
      screen.getByRole('img', { name: 'Fanja Andrianjafy : Caméra indisponible' }),
    ).toBeTruthy();
    cleanup();
    // Un écran partagé se montre, caméra coupée ou non.
    panel({}, { camera: false, sharing: true });
    expect(screen.queryByRole('img', { name: /Fanja/ })).toBeNull();
  });
});
