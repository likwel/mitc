/** Questions de test tirées de l'aide-mémoire : une par notion, pour tout couvrir. */
import type { Question } from './format.js';

export interface Notion {
  group: string;
  term: string;
  description: string;
}

export function parseNotions(sheet: string): Notion[] {
  let group = '';
  const notions: Notion[] = [];
  for (const line of sheet
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)) {
    if (line.startsWith('# ')) {
      group = line.slice(2);
      continue;
    }
    const [term, ...rest] = line.split(' :: ');
    notions.push({ group, term: term!, description: rest.join(' :: ') });
  }
  return notions;
}

const LINKS = new Set([
  'de',
  'du',
  'des',
  'la',
  'le',
  'les',
  'et',
  'ou',
  'en',
  'un',
  'une',
  'au',
  'aux',
  'à',
  'par',
  'pour',
  'sur',
  'avec',
  'sans',
]);
const letter = '[\\p{L}\\p{N}_]';

/** Cache dans l'énoncé les mots du nom cherché, pour ne pas souffler la réponse. */
export function hide(term: string, description: string): string {
  const words = term
    .split(/[^\p{L}\p{N}_]+/u)
    .filter((word) => word.length >= 2 && !LINKS.has(word.toLowerCase()));
  return words.reduce(
    (text, word) => text.replace(new RegExp(`(?<!${letter})${word}(?!${letter})`, 'giu'), '…'),
    description,
  );
}

export function questionsFrom(sheet: string): Question[] {
  const notions = parseNotions(sheet);
  return notions.map((notion, index) => {
    // Les autres réponses viennent d'abord du même groupe : elles sont plus proches.
    const following = [...notions.slice(index + 1), ...notions.slice(0, index)];
    const near = following.filter((other) => other.group === notion.group);
    const others = [...near, ...following.filter((other) => other.group !== notion.group)];
    const wrong = [...new Set(others.map((other) => other.term))]
      .filter((term) => term !== notion.term)
      .slice(0, 3);
    return [
      // La rubrique donne le contexte aux descriptions courtes.
      `${notion.group} : quelle notion correspond à « ${hide(notion.term, notion.description)} » ?`,
      notion.term,
      wrong,
      `${notion.term} : ${notion.description}`,
    ];
  });
}
