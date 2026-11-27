import type { Level } from '@formeo/shared';

/** Un fichier que l'apprenant peut télécharger pour essayer chez lui. */
export type ExampleFile = [name: string, language: string, code: string];

/**
 * Résultat attendu, montré dans l'onglet « Aperçu » : page web, sortie de terminal
 * ou tableau Markdown.
 */
export type Preview = [kind: 'html' | 'texte' | 'tableau', content: string];

export interface Example {
  intro: string;
  files: ExampleFile[];
  preview: Preview;
  /** Ce qu'il faut comprendre, en face du code et de son résultat. */
  explain: string[];
}

/** Exemples d'un domaine, par niveau puis par numéro de chapitre (à partir de 0). */
export type DomainExamples = Partial<Record<Level, Record<number, Example>>>;
