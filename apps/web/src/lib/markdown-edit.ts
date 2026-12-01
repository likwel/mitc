/** Ce que fait chaque bouton de l'éditeur Markdown, sans toucher à la page. */
export type EditAction =
  | 'heading'
  | 'bold'
  | 'italic'
  | 'code'
  | 'link'
  | 'bullets'
  | 'numbers'
  | 'quote'
  | 'codeblock'
  | 'table'
  | 'example';

export interface Edit {
  /** Passage remplacé. */
  from: number;
  to: number;
  insert: string;
  /** Sélection après le remplacement. */
  selectFrom: number;
  selectTo: number;
}

const wraps = {
  bold: ['**', 'texte en gras'],
  italic: ['_', 'texte en italique'],
  code: ['`', 'code'],
} as const;

const prefixes = {
  heading: () => '## ',
  bullets: () => '- ',
  numbers: (line: number) => `${line + 1}. `,
  quote: () => '> ',
} as const;
const PREFIX = { heading: /^## /, bullets: /^- /, numbers: /^\d+\. /, quote: /^> / };

/** Blocs à compléter ; « ⟨…⟩ » entoure la partie sélectionnée après l'insertion. */
const blocks = {
  codeblock: '```js\n⟨console.log("Bonjour");⟩\n```',
  table: '| ⟨Colonne 1⟩ | Colonne 2 |\n| --- | --- |\n| Valeur | Valeur |',
  // Un exemple en deux onglets, avec le fichier à télécharger (voir le README).
  example:
    '```html fichier=exemple.html\n⟨<h1>Bonjour</h1>⟩\n```\n\n~~~apercu html\n<h1>Bonjour</h1>\n~~~',
};

export function markdownEdit(action: EditAction, value: string, start: number, end: number): Edit {
  const selected = value.slice(start, end);

  if (action === 'bold' || action === 'italic' || action === 'code') {
    const [mark, sample] = wraps[action];
    // Déjà entouré : le bouton retire la mise en forme.
    if (value.slice(start - mark.length, start) === mark && value.startsWith(mark, end)) {
      return {
        from: start - mark.length,
        to: end + mark.length,
        insert: selected,
        selectFrom: start - mark.length,
        selectTo: end - mark.length,
      };
    }
    const text = selected || sample;
    return {
      from: start,
      to: end,
      insert: `${mark}${text}${mark}`,
      selectFrom: start + mark.length,
      selectTo: start + mark.length + text.length,
    };
  }

  if (action === 'link') {
    const text = selected || 'texte du lien';
    const url = 'https://';
    const address = start + text.length + 3;
    return {
      from: start,
      to: end,
      insert: `[${text}](${url})`,
      selectFrom: address,
      selectTo: address + url.length,
    };
  }

  if (action === 'heading' || action === 'bullets' || action === 'numbers' || action === 'quote') {
    const from = value.lastIndexOf('\n', start - 1) + 1;
    // Une sélection qui s'arrête juste après un retour à la ligne n'inclut pas la suivante.
    const last = end > start && value[end - 1] === '\n' ? end - 1 : end;
    const next = value.indexOf('\n', last);
    const to = next < 0 ? value.length : next;
    const lines = value.slice(from, to).split('\n');
    const remove = lines.every((line) => PREFIX[action].test(line));
    const insert = lines
      .map((line, i) =>
        remove ? line.replace(PREFIX[action], '') : `${prefixes[action](i)}${line}`,
      )
      .join('\n');
    const caret = from + insert.length;
    return {
      from,
      to,
      insert,
      selectFrom: lines.length > 1 ? from : caret,
      selectTo: caret,
    };
  }

  // Un bloc occupe son propre paragraphe.
  const before = value.slice(0, start);
  const after = value.slice(end);
  const lead = !before || before.endsWith('\n\n') ? '' : before.endsWith('\n') ? '\n' : '\n\n';
  const tail = after.startsWith('\n\n')
    ? ''
    : after.startsWith('\n')
      ? '\n'
      : after
        ? '\n\n'
        : '\n';
  const [head = '', rest = ''] = blocks[action].split('⟨');
  const [sample = '', foot = ''] = rest.split('⟩');
  const text = action === 'table' ? sample : selected || sample;
  const selectFrom = start + lead.length + head.length;
  return {
    from: start,
    to: end,
    insert: `${lead}${head}${text}${foot}${tail}`,
    selectFrom,
    selectTo: selectFrom + text.length,
  };
}
