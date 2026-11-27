import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Markdown } from '../components/Markdown';
import { splitExamples } from '../lib/examples';

const lesson = `## Exemple

Une requête.

~~~sql fichier=requete.sql
SELECT 1;
~~~

~~~apercu
| un |
| --- |
| 1 |
~~~

### Explication

~~~js
const libre = true;
~~~`;

describe('exemples', () => {
  it('réunit fichiers et aperçu, et laisse les autres blocs en place', () => {
    const segments = splitExamples(lesson);
    expect(segments.map((s) => s.type)).toEqual(['markdown', 'example', 'markdown']);
    expect(segments[1]).toMatchObject({
      files: [{ name: 'requete.sql', language: 'sql', code: 'SELECT 1;' }],
      preview: { kind: 'markdown' },
    });
    expect(segments[2]).toMatchObject({ text: expect.stringContaining('const libre') });
  });

  it('montre l’aperçu d’abord, puis le code à télécharger', async () => {
    const blobs: Blob[] = [];
    URL.createObjectURL = vi.fn((blob: Blob) => (blobs.push(blob), 'blob:x'));
    URL.revokeObjectURL = vi.fn();
    const names: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      names.push(this.download);
    });
    const user = userEvent.setup();
    render(<Markdown>{lesson}</Markdown>);

    const preview = screen.getByRole('tab', { name: 'Aperçu' });
    expect(preview.getAttribute('aria-selected')).toBe('true');
    await user.click(screen.getByRole('tab', { name: 'Code' }));
    await user.click(screen.getByRole('button', { name: 'Télécharger requete.sql' }));

    expect(names).toEqual(['requete.sql']);
    const content = await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.readAsText(blobs[0]!);
    });
    expect(content).toBe('SELECT 1;\n');
  });
});
