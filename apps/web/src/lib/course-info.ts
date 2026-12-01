import { useState } from 'react';

/**
 * Repliées partout à l'ouverture, pour laisser la place à la leçon. La clé du lecteur a changé
 * quand son réglage par défaut a changé : les choix mémorisés avant ne le contredisent pas.
 */
const places = {
  reader: { key: 'formeo:informations-lecteur', open: false },
  live: { key: 'formeo:informations-salle', open: false },
};

/** Le navigateur peut refuser la mémorisation (navigation privée) : on s'en passe. */
function remembered(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

/**
 * Bandeaux d'information au-dessus de la leçon. Le choix de chacun est mémorisé, séparément pour
 * le lecteur et pour la salle de cours.
 */
export function useCourseInfo(place: keyof typeof places = 'reader') {
  const { key, open: byDefault } = places[place];
  const [open, setOpen] = useState(() => {
    const choice = remembered(key);
    return choice === null ? byDefault : choice === 'open';
  });
  /** Vrai après un clic : le bouton qui remplace l'autre reprend alors le focus. */
  const [toggled, setToggled] = useState(false);
  const show = (next: boolean) => {
    setOpen(next);
    setToggled(true);
    try {
      localStorage.setItem(key, next ? 'open' : 'closed');
    } catch {
      // Le choix reste connu tant que la page est ouverte.
    }
  };
  return { open, toggled, show };
}

export type CourseInfo = ReturnType<typeof useCourseInfo>;
