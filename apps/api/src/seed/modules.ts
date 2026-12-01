/**
 * Modules développés : pour tenir la durée prévue, un chapitre reçoit des ateliers rédigés, en
 * plus de sa leçon « Comprendre » et de son exemple. Un fichier par module dans `modules/`,
 * découpé par des lignes « === Titre | minutes ». Deux titres désignent les leçons existantes :
 * « @comprendre » (sa durée seule) et « @exemple » (sa durée, et ce qui s'ajoute à sa suite).
 *
 * Dans une leçon, chaque partie de premier niveau annonce son temps (« ## Titre · 10 min ») :
 * leur somme est la durée de la leçon.
 */
import { existsSync, readFileSync } from 'node:fs';
import type { Level } from '@formeo/shared';
import { levelFiles } from './cours.js';
import type { Domain } from './format.js';

export interface Section {
  title: string;
  minutes: number;
  content: string;
}

export interface DetailedModule {
  theoryMinutes: number;
  workshops: Section[];
  example: Section;
}

export function parseModule(source: string): DetailedModule {
  const sections: Section[] = [];
  for (const [index, line] of source.split('\n').entries()) {
    const opening = /^=== (.+?) \| (\d+)$/.exec(line);
    if (opening) {
      sections.push({ title: opening[1]!, minutes: Number(opening[2]), content: '' });
    } else if (sections.length) {
      sections.at(-1)!.content += `${line}\n`;
    } else if (line.trim()) {
      throw new Error(`Ligne ${index + 1} avant la première leçon : ${line}`);
    }
  }
  for (const section of sections) section.content = section.content.trim();
  const named = (title: string) => {
    const found = sections.find((section) => section.title === title);
    if (!found) throw new Error(`Section « ${title} » absente du module.`);
    return found;
  };
  return {
    theoryMinutes: named('@comprendre').minutes,
    example: named('@exemple'),
    workshops: sections.filter((section) => !section.title.startsWith('@')),
  };
}

/** Minutes annoncées par les parties d'une leçon. */
export const timedMinutes = (content: string) =>
  [...content.matchAll(/^## .+ · (\d+) min$/gm)].reduce((total, [, n]) => total + Number(n), 0);

/** Le module développé d'un chapitre (numéroté à partir de 0), s'il est déjà rédigé. */
export function detailedModule(domain: Domain, level: Level, index: number): DetailedModule | null {
  const url = new URL(`./modules/${domain}-${levelFiles[level]}-${index + 1}.md`, import.meta.url);
  return existsSync(url) ? parseModule(readFileSync(url, 'utf8')) : null;
}
