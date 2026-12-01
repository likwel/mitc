import { cleanup, render } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { LearnerAccount } from '../components/LearnerAccount';
import { billing } from './billing';

afterEach(cleanup);

const text = (props: ComponentProps<typeof LearnerAccount>) =>
  render(<LearnerAccount {...props} />).container.textContent;

describe('temps écoulé et montant à payer', () => {
  it('donne le temps, l’estimation, le facturé et le montant dû au formateur', () => {
    const shown = text({ billing: billing(), seconds: 6100 });
    expect(shown).toMatch(/Temps écoulé : 1 h 41/);
    expect(shown).toMatch(/Heures terminées : 1 h sur 1 h 30 prévues/);
    expect(shown).toMatch(/Estimation : 18\s000\sAr/);
    expect(shown).toMatch(/Facturé : 20\s000\sAr pour 1 h 40/);
    expect(shown).toMatch(/Déjà payé : 5\s000\sAr/);
    expect(shown).toMatch(/À payer au formateur : 15\s000\sAr$/);
    expect(shown).not.toMatch(/Temps total final/);
  });

  it('sur une ligne, s’en tient au temps, au facturé et au montant dû', () => {
    const shown = text({ billing: billing(), seconds: 45, layout: 'bar' });
    expect(shown).toMatch(/Temps écoulé : 45 s/);
    expect(shown).not.toMatch(/Estimation|Heures terminées/);
  });

  it('ajoute le temps total final une fois la formation terminée', () => {
    expect(text({ billing: billing(), seconds: 4000, finalSeconds: 3720 })).toMatch(
      /Temps total final : 1 h 02/,
    );
  });

  it('écrit « Non défini » sans tarif', () => {
    expect(text({ billing: billing({ billedAr: null, lateAr: null, totalAr: null }) })).toMatch(
      /Estimation : Non défini.*À payer au formateur : Non défini$/,
    );
  });
});
