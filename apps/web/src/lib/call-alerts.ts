import { useEffect, useRef } from 'react';
import type { Call } from '../components/CallRoom';
import { useToast } from '../components/Toast';

const outcomes = {
  granted: 'Le formateur vous a donné la main.',
  refused: 'Le formateur n’a pas donné suite à votre demande.',
  revoked: 'Le formateur a repris la main.',
  seen: 'Le formateur a vu votre main levée.',
};

/**
 * Annonce à l'apprenant les réponses du formateur, et au formateur les mains qui se lèvent. Les
 * demandes restent affichées dans la barre de la salle, avec leurs boutons.
 */
export function useCallAlerts(call: Call) {
  const notify = useToast();
  const permission = call.state?.permission;
  useEffect(() => {
    if (permission) notify(outcomes[permission.outcome], 'info');
  }, [permission, notify]);

  const teaches = call.me?.role === 'INSTRUCTOR';
  const raised = teaches ? call.room!.participants.filter((p) => p.requesting) : [];
  const key = raised.map((p) => p.userId).join();
  const known = useRef<number[]>([]);
  useEffect(() => {
    for (const person of raised) {
      if (!known.current.includes(person.userId)) notify(`✋ ${person.name} lève la main.`, 'info');
    }
    known.current = raised.map((p) => p.userId);
  }, [key, notify]);
}
