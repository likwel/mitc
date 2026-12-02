/**
 * Fichiers à télécharger d'une formation (classeurs d'exercices). Ils sont construits à la
 * demande à partir du code, jamais enregistrés : un seul exemplaire en mémoire par fichier.
 */
import type { CourseFile } from '@formeo/shared';
import { slugify } from '../../lib/text.js';
import { buildAnalystWorkbook } from './analyst-workbook.js';

export const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

interface FileSpec extends CourseFile {
  build: () => Promise<Buffer>;
}

export const ANALYST_BEGINNER = 'Data Analyst : Excel, SQL, Power BI et Talend';

const files: Record<string, FileSpec[]> = {
  [slugify(ANALYST_BEGINNER)]: [
    {
      name: 'data-analyst-debutant.xlsx',
      title: 'Classeur d’exercices (Excel)',
      description:
        'Ventes, produits, clients et calendrier de janvier à septembre 2026, un fichier à nettoyer, les exercices d’Excel et les résultats attendus des cinq modules.',
      build: buildAnalystWorkbook,
    },
  ],
};

export const courseFiles = (slug: string): CourseFile[] =>
  (files[slug] ?? []).map(({ name, title, description }) => ({ name, title, description }));

const cache = new Map<string, Promise<Buffer>>();

/** Le fichier demandé, ou rien s'il n'existe pas pour cette formation. */
export function courseFile(slug: string, name: string): Promise<Buffer> | null {
  const spec = files[slug]?.find((file) => file.name === name);
  if (!spec) return null;
  const key = `${slug}/${name}`;
  let built = cache.get(key);
  if (!built) {
    built = spec.build();
    // Un échec ne reste pas en mémoire : la demande suivante réessaie.
    built.catch(() => cache.delete(key));
    cache.set(key, built);
  }
  return built;
}

/** Adresse d'un fichier de formation, telle qu'écrite dans les leçons. */
export const courseFileUrl = (slug: string, name: string) =>
  `/api/courses/${encodeURIComponent(slug)}/files/${encodeURIComponent(name)}`;
