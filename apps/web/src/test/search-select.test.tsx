import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { pageNumbers } from '../components/Pagination';
import { SearchSelect } from '../components/SearchSelect';

afterEach(cleanup);

const options = [
  { value: '1', label: 'Débutant', group: 'Niveaux' },
  { value: '2', label: 'Intermédiaire', group: 'Niveaux' },
  { value: '3', label: 'Expert', group: 'Niveaux' },
];

function Select({ onChange }: { onChange: (value: string) => void }) {
  const [value, setValue] = useState('1');
  return (
    <SearchSelect
      aria-label="Niveau"
      value={value}
      options={options}
      onChange={(next) => {
        setValue(next);
        onChange(next);
      }}
    />
  );
}

const field = () => screen.getByRole('combobox', { name: 'Niveau' });
const search = () => screen.getByRole('searchbox', { name: 'Rechercher dans la liste' });
const names = () => screen.queryAllByRole('option').map((option) => option.textContent);

describe('liste déroulante avec recherche', () => {
  it('filtre sans tenir compte des accents puis choisit au clavier', () => {
    const changed = vi.fn();
    render(<Select onChange={changed} />);
    expect(field().textContent).toBe('Débutant');

    fireEvent.click(field());
    expect(names()).toEqual(['Débutant', 'Intermédiaire', 'Expert']);
    fireEvent.change(search(), { target: { value: 'INTERMEDIAIRE' } });
    expect(names()).toEqual(['Intermédiaire']);
    fireEvent.keyDown(search(), { key: 'Enter' });

    expect(changed).toHaveBeenCalledWith('2');
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(field().textContent).toBe('Intermédiaire');
    expect(document.activeElement).toBe(field());
  });

  it('annonce l’absence de résultat et se ferme avec Échap sans rien changer', () => {
    const changed = vi.fn();
    render(<Select onChange={changed} />);
    fireEvent.click(field());
    fireEvent.change(search(), { target: { value: 'zzz' } });
    expect(screen.getByText('Aucun résultat')).toBeTruthy();
    fireEvent.keyDown(search(), { key: 'Enter' });
    fireEvent.keyDown(search(), { key: 'Escape' });
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(changed).not.toHaveBeenCalled();
  });

  it('se parcourt avec les flèches et s’ouvre en tapant', () => {
    const changed = vi.fn();
    render(<Select onChange={changed} />);
    fireEvent.keyDown(field(), { key: 'e' });
    expect((search() as HTMLInputElement).value).toBe('e');
    fireEvent.change(search(), { target: { value: '' } });
    fireEvent.keyDown(search(), { key: 'ArrowDown' });
    fireEvent.keyDown(search(), { key: 'ArrowDown' });
    fireEvent.keyDown(search(), { key: 'Enter' });
    expect(changed).toHaveBeenCalledWith('3');
  });
});

describe('numéros de page', () => {
  it('garde les extrémités et les voisines', () => {
    expect(pageNumbers(1, 3)).toEqual([1, 2, 3]);
    expect(pageNumbers(1, 9)).toEqual([1, 2, 0, 9]);
    expect(pageNumbers(5, 9)).toEqual([1, 0, 4, 5, 6, 0, 9]);
    expect(pageNumbers(4, 9)).toEqual([1, 2, 3, 4, 5, 0, 9]);
  });
});
