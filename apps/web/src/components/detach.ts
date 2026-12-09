import { createContext, useContext } from 'react';

/** Où se trouve la vidéo : dans la colonne de la salle, flottante, ou dans une autre fenêtre. */
export interface Detach {
  mode: 'docked' | 'floating' | 'window';
  /** Détache la vidéo dans la page. */
  float: () => void;
  /** Absent si ce navigateur ne sait pas ouvrir une autre fenêtre. */
  openWindow?: () => void;
  /** Remet la vidéo dans la colonne de la salle. */
  dock: () => void;
  /** Ce que fait « Raccrocher » en plus de quitter l'appel ; la page de la salle le donne. */
  hangUp: (handler: (() => void) | undefined) => void;
}

/** Hors de l'hébergeur de l'appel (tests, pages sans visio), la vidéo reste en place. */
export const DetachContext = createContext<Detach>({
  mode: 'docked',
  float: () => {},
  dock: () => {},
  hangUp: () => {},
});

export const useDetach = () => useContext(DetachContext);
