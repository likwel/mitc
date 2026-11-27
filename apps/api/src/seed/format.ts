import type { Level } from '@formeo/shared';

/** Question : énoncé, bonne réponse, mauvaises réponses, explication. */
export type Question = [prompt: string, good: string, bad: string[], explanation: string];

/** Séance du programme : titre, durée en heures, points abordés. */
export type Theme = [title: string, hours: number, topics: string[]];

export interface Formation {
  domain: Domain;
  level: Level;
  title: string;
  subtitle: string;
  prerequisites: string;
  objective: string;
  outcomes: string[];
  themes: Theme[];
  tools: string[];
  deliverable: string;
  quiz: Question[];
}

export const domains = {
  web: 'Développement Web',
  analyst: 'Data Analyst',
  engineer: 'Data Engineer',
  genai: 'IA générative',
  datascience: 'IA pour la Data Science',
} as const;
export type Domain = keyof typeof domains;

/** Tarif du syllabus, par heure de formation et par participant. */
export const PRICE_PER_HOUR_AR = 12_000;
export const SESSION_HOURS = 3;

/**
 * Contenu d'un chapitre : introduction, points essentiels, exemple, exercice et test.
 * Les blocs de code utilisent « ~~~ » pour rester lisibles dans les chaînes TypeScript.
 */
export type Chapter = [
  intro: string,
  points: string[],
  example: string,
  exercise: string,
  test: Question[],
];

/** Chapitres d'un domaine, dans l'ordre des thèmes de chaque formation. */
export type DomainChapters = Record<Level, Chapter[]>;

/**
 * Aide-mémoire d'un chapitre. Une ligne par notion « notion :: à retenir » ; une ligne
 * commençant par « # » ouvre un groupe.
 */
export type DomainEssentials = Record<Level, string[]>;
