/**
 * Cours détaillés : pour chaque chapitre, une explication de chaque notion de
 * l'aide-mémoire, puis des exercices corrigés. Un fichier texte par formation dans
 * `cours/`, avec les lignes suivantes :
 *
 *   === 2                 chapitre 2
 *   @ Nom de la notion    identique à celui de l'aide-mémoire
 *   Une phrase d'explication.
 *   > une ligne d'exemple (code ou formule)
 *   ? Énoncé d'un exercice
 *   = Son corrigé (suivi au besoin de lignes « > »)
 */
import { readFileSync } from 'node:fs';
import type { Level } from '@formeo/shared';
import type { Domain } from './format.js';

export interface Part {
  code: boolean;
  lines: string[];
}
export interface Exercise {
  question: Part[];
  answer: Part[];
}
export interface ChapterCourse {
  notions: Map<string, Part[]>;
  exercises: Exercise[];
}

export function parseCourse(source: string): ChapterCourse[] {
  const chapters: ChapterCourse[] = [];
  let chapter: ChapterCourse | undefined;
  let block: Part[] | undefined;
  const add = (code: boolean, line: string, at: number) => {
    if (!block) throw new Error(`Ligne ${at} hors d’une notion ou d’un exercice : ${line}`);
    const last = block.at(-1);
    if (last && last.code === code) last.lines.push(line);
    else block.push({ code, lines: [line] });
  };

  for (const [index, raw] of source.split('\n').entries()) {
    const line = raw.trimEnd();
    const at = index + 1;
    const opening = /^=== (\d+)$/.exec(line);
    if (opening) {
      chapter = { notions: new Map(), exercises: [] };
      chapters[Number(opening[1]) - 1] = chapter;
      block = undefined;
    } else if (!line) {
      continue;
    } else if (!chapter) {
      throw new Error(`Ligne ${at} avant le premier chapitre : ${line}`);
    } else if (line.startsWith('@ ')) {
      const term = line.slice(2);
      if (chapter.notions.has(term)) throw new Error(`Notion en double, ligne ${at} : ${term}`);
      block = [];
      chapter.notions.set(term, block);
    } else if (line.startsWith('? ')) {
      const exercise: Exercise = { question: [], answer: [] };
      chapter.exercises.push(exercise);
      block = exercise.question;
      add(false, line.slice(2), at);
    } else if (line.startsWith('= ')) {
      const exercise = chapter.exercises.at(-1);
      if (!exercise) throw new Error(`Corrigé sans exercice, ligne ${at}`);
      if (block !== exercise.answer) block = exercise.answer;
      add(false, line.slice(2), at);
    } else if (line === '>' || line.startsWith('> ')) {
      add(true, line.slice(2), at);
    } else {
      add(false, line, at);
    }
  }
  return chapters;
}

export const levelFiles: Record<Level, string> = {
  BEGINNER: 'debutant',
  INTERMEDIATE: 'intermediaire',
  ADVANCED: 'avance',
  EXPERT: 'expert',
};

const cache = new Map<string, ChapterCourse[]>();

export function courseText(domain: Domain, level: Level): ChapterCourse[] {
  const name = `${domain}-${levelFiles[level]}`;
  let chapters = cache.get(name);
  if (!chapters) {
    const source = readFileSync(new URL(`./cours/${name}.txt`, import.meta.url), 'utf8');
    chapters = parseCourse(source);
    cache.set(name, chapters);
  }
  return chapters;
}
