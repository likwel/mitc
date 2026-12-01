import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { MarkdownEditor } from '../components/MarkdownEditor';
import { splitExamples } from '../lib/examples';
import { markdownEdit, type EditAction } from '../lib/markdown-edit';

afterEach(cleanup);

/** Le texte après l'action, avec « [ ] » autour de la sélection obtenue. */
function apply(action: EditAction, marked: string) {
  const start = marked.indexOf('[');
  const end = marked.indexOf(']') - 1;
  const value = marked.replace(/[[\]]/g, '');
  const edit = markdownEdit(action, value, start, end);
  const next = value.slice(0, edit.from) + edit.insert + value.slice(edit.to);
  return `${next.slice(0, edit.selectFrom)}[${next.slice(edit.selectFrom, edit.selectTo)}]${next.slice(edit.selectTo)}`;
}

describe('mise en forme Markdown', () => {
  it('entoure la sélection, et retire la mise en forme au second clic', () => {
    expect(apply('bold', 'un [mot] ici')).toBe('un **[mot]** ici');
    expect(apply('bold', 'un **[mot]** ici')).toBe('un [mot] ici');
    expect(apply('italic', '[]')).toBe('_[texte en italique]_');
    expect(apply('code', 'la [balise]')).toBe('la `[balise]`');
    expect(apply('link', 'voir [ici]')).toBe('voir [ici]([https://])');
  });

  it('préfixe toutes les lignes choisies, ou les nettoie', () => {
    expect(apply('bullets', '[un\ndeux]')).toBe('[- un\n- deux]');
    expect(apply('bullets', '[- un\n- deux]')).toBe('[un\ndeux]');
    expect(apply('numbers', 'avant\n[un\ndeux]\naprès')).toBe('avant\n[1. un\n2. deux]\naprès');
    expect(apply('heading', 'Mon ti[]tre')).toBe('## Mon titre[]');
    expect(apply('quote', '[un\n]deux')).toMatch(/^> un/);
  });

  it('place un bloc dans son propre paragraphe', () => {
    expect(apply('codeblock', 'Texte[]')).toBe('Texte\n\n```js\n[console.log("Bonjour");]\n```\n');
    expect(apply('table', '[]')).toMatch(/^\| \[Colonne 1\] \| Colonne 2 \|\n\| --- \|/);
    // L'exemple inséré est bien reconnu par le lecteur : deux onglets et un fichier.
    const inserted = markdownEdit('example', '', 0, 0).insert;
    expect(splitExamples(inserted)).toMatchObject([
      { type: 'example', files: [{ name: 'exemple.html' }], preview: { kind: 'html' } },
    ]);
  });
});

function Editor() {
  const [value, setValue] = useState('bonjour');
  return <MarkdownEditor value={value} onChange={setValue} aria-label="Contenu" />;
}

describe('éditeur Markdown', () => {
  const area = () => screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Contenu' });

  it('met en forme par les boutons et les raccourcis, en gardant la sélection', () => {
    render(<Editor />);
    area().setSelectionRange(0, 7);
    fireEvent.click(screen.getByRole('button', { name: 'Gras (Ctrl+B)' }));
    expect(area().value).toBe('**bonjour**');
    expect([area().selectionStart, area().selectionEnd]).toEqual([2, 9]);
    fireEvent.keyDown(area(), { key: 'i', ctrlKey: true });
    expect(area().value).toBe('**_bonjour_**');
    fireEvent.click(screen.getByRole('button', { name: 'Titre' }));
    expect(area().value).toBe('## **_bonjour_**');
  });

  it('montre l’aperçu, où les boutons de mise en forme sont inactifs', () => {
    render(<Editor />);
    fireEvent.change(area(), { target: { value: '## Chapitre\n\nDu **texte**.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Aperçu' }));
    const preview = screen.getByRole('region', { name: 'Aperçu du contenu' });
    expect(preview.querySelector('h2')!.textContent).toBe('Chapitre');
    expect(preview.querySelector('strong')!.textContent).toBe('texte');
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Titre' }).disabled).toBe(true);
  });
});
