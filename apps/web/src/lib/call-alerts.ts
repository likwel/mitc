import { useEffect } from 'react';
import type { Call } from '../components/CallRoom';
import { useToast } from '../components/Toast';

const outcomes = {
  granted: 'Le formateur vous a donné la main.',
  refused: 'Le formateur n’a pas donné suite à votre demande.',
  revoked: 'Le formateur a repris la main.',
};

/**
 * Annonce à l'apprenant les réponses du formateur. Les demandes, elles, s'affichent chez le
 * formateur dans la barre de la salle, avec leurs boutons.
 */
export function useCallAlerts(call: Call) {
  const notify = useToast();
  const permission = call.state?.permission;
  useEffect(() => {
    if (permission) notify(outcomes[permission.outcome], 'info');
  }, [permission, notify]);
}
