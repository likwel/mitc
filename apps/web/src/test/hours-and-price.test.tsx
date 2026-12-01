import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { HoursAndPrice } from '../components/HoursAndPrice';
import { billing } from './billing';

afterEach(cleanup);

describe('badge « Heures et prix »', () => {
  it('cache les heures et le prix jusqu’au clic, puis les cache à nouveau', () => {
    const { container } = render(
      <HoursAndPrice title="SQL débutant" billing={billing()} seconds={754} finalSeconds={null}>
        <button type="button">Détail du temps</button>
      </HoursAndPrice>,
    );
    const badge = screen.getByRole('button', { name: /^Heures et prix ?: SQL débutant$/ });
    expect(badge.getAttribute('aria-expanded')).toBe('false');
    expect(container.textContent).not.toMatch(/15\s000|Temps écoulé|Détail du temps/);

    fireEvent.click(badge);
    expect(badge.getAttribute('aria-expanded')).toBe('true');
    expect(container.textContent).toMatch(/Temps écoulé : 12 min 34 s/);
    expect(container.textContent).toMatch(/À payer au formateur : 15\s000\sAr/);
    expect(screen.getByRole('button', { name: 'Détail du temps' })).toBeTruthy();

    fireEvent.click(badge);
    expect(container.textContent).not.toMatch(/15\s000|Temps écoulé/);
  });
});
