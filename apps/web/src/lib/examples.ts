/**
 * Repère les exemples dans le Markdown d'une leçon : des blocs de code nommés
 * (« ~~~sql fichier=ventes.sql ») éventuellement suivis de leur résultat (« ~~~apercu »).
 */
export interface ExampleFile {
  name: string;
  language: string;
  code: string;
}

export interface ExamplePreview {
  kind: 'html' | 'texte' | 'markdown';
  content: string;
}

export type Segment =
  | { type: 'markdown'; text: string }
  | { type: 'example'; files: ExampleFile[]; preview: ExamplePreview | null };

const FENCE = /^(~{3,}|`{3,})\s*(.*)$/;

export function splitExamples(markdown: string): Segment[] {
  const lines = markdown.split('\n');
  const segments: Segment[] = [];
  let text: string[] = [];
  let example: Extract<Segment, { type: 'example' }> | null = null;

  const flushText = () => {
    if (text.some((line) => line.trim())) {
      segments.push({ type: 'markdown', text: text.join('\n') });
    }
    text = [];
  };
  const closeExample = () => {
    if (example) segments.push(example);
    example = null;
  };

  for (let i = 0; i < lines.length; i++) {
    const opening = FENCE.exec(lines[i]!);
    if (!opening) {
      // Seules des lignes vides peuvent séparer les blocs d'un même exemple.
      if (example && !lines[i]!.trim()) continue;
      closeExample();
      text.push(lines[i]!);
      continue;
    }
    const [, mark, info = ''] = opening;
    let end = i + 1;
    while (end < lines.length && !lines[end]!.startsWith(mark!)) end++;
    const code = lines.slice(i + 1, end).join('\n');
    const name = /(?:^|\s)fichier=([\w.-]+)/.exec(info)?.[1];
    const preview = /^apercu(?:\s+(html|texte))?\s*$/.exec(info);

    if (name || preview) {
      flushText();
      // Un nouveau fichier après un aperçu commence l'exemple suivant.
      if (example?.preview) closeExample();
      example ??= { type: 'example', files: [], preview: null };
      if (name) example.files.push({ name, language: info.split(/\s/)[0]!, code });
      else {
        const kind = (preview![1] ?? 'markdown') as ExamplePreview['kind'];
        example.preview = { kind, content: code };
      }
    } else {
      closeExample();
      text.push(...lines.slice(i, end + 1));
    }
    i = end;
  }
  closeExample();
  flushText();
  return segments;
}

/** Enregistre un fichier d'exemple sur le poste de l'apprenant. */
export function downloadFile({ name, code }: ExampleFile) {
  const url = URL.createObjectURL(new Blob([`${code}\n`], { type: 'text/plain;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  // Laisse au navigateur le temps de lire le fichier.
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
