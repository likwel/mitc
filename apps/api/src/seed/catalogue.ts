/** Import du catalogue de formations. Peut être rejoué : rien de modifié à la main n'est écrasé. */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { lessonSchema, type LessonInput } from '@formeo/shared';
import type { PrismaClient } from '../generated/prisma/client.js';
import { searchText } from '../features/studio/studio.service.js';
import { slugify } from '../lib/text.js';
import { analyst } from './chapitres/data-analyst.js';
import { engineer } from './chapitres/data-engineer.js';
import { datascience } from './chapitres/data-science.js';
import { genai } from './chapitres/ia-generative.js';
import { web } from './chapitres/web.js';
import { courseText, type ChapterCourse, type Exercise, type Part } from './cours.js';
import { analystEssentials } from './essentiels/data-analyst.js';
import { engineerEssentials } from './essentiels/data-engineer.js';
import { datascienceEssentials } from './essentiels/data-science.js';
import { genaiEssentials } from './essentiels/ia-generative.js';
import { webEssentials } from './essentiels/web.js';
import { analystExamples } from './exemples/data-analyst.js';
import { engineerExamples } from './exemples/data-engineer.js';
import { datascienceExamples } from './exemples/data-science.js';
import type { DomainExamples, Example } from './exemples/format.js';
import { genaiExamples } from './exemples/ia-generative.js';
import { webExamples } from './exemples/web.js';
import { courseFiles, courseFileUrl } from '../features/resources/resources.js';
import { detailedModule } from './modules.js';
import { parseNotions, questionsFrom } from './questions.js';
import {
  domains,
  PRICE_PER_HOUR_AR,
  SESSION_HOURS,
  type Chapter,
  type Domain,
  type DomainChapters,
  type DomainEssentials,
  type Formation,
  type Question,
} from './format.js';
import { advanced } from './formations-avance.js';
import { beginner } from './formations-debutant.js';
import { expert } from './formations-expert.js';
import { intermediate } from './formations-intermediaire.js';

/** Dans l'ordre d'affichage : domaine par domaine, du débutant à l'expert. */
export const formations: Formation[] = Object.keys(domains).flatMap((domain) =>
  [beginner, intermediate, advanced, expert].map((level) =>
    level.find((formation) => formation.domain === domain)!,
  ),
);

export const chapters: Record<Domain, DomainChapters> = {
  web,
  analyst,
  engineer,
  genai,
  datascience,
};

export const essentials: Record<Domain, DomainEssentials> = {
  web: webEssentials,
  analyst: analystEssentials,
  engineer: engineerEssentials,
  genai: genaiEssentials,
  datascience: datascienceEssentials,
};

export const examples: Record<Domain, DomainExamples> = {
  web: webExamples,
  analyst: analystExamples,
  engineer: engineerExamples,
  genai: genaiExamples,
  datascience: datascienceExamples,
};

const previewLabels = { html: 'apercu html', texte: 'apercu texte', tableau: 'apercu' } as const;

/**
 * Exemple avec fichiers : le lecteur réunit les blocs en deux onglets, « Aperçu » et
 * « Code », et propose le téléchargement de chaque fichier.
 */
function kitContent({ intro, files, preview, explain }: Example, exercise: string): string {
  const blocks = files.map(
    ([name, language, code]) => `~~~${language} fichier=${name}\n${code}\n~~~`,
  );
  const [kind, result] = preview;
  blocks.push(`~~~${previewLabels[kind]}\n${result}\n~~~`);
  return [
    `## Exemple\n\n${intro}`,
    ...blocks,
    `### Explication\n\n${explain.map((line) => `- ${cell(line)}`).join('\n')}`,
    `## À vous de jouer\n\n${exercise}`,
  ].join('\n\n');
}

const basicExample = ([, , example, exercise]: Chapter) =>
  `## Exemple\n\n${example}\n\n## À vous de jouer\n\n${exercise}`;

/** Ce que chaque chapitre fait du classeur de la formation, quand elle en a un. */
const workbookUse = [
  'Pour ce chapitre : **ventes**, **produits** et **clients** (les données du cours, et le tableau croisé dynamique à construire), puis **Ex 1.1**, **Ex 1.2** et **Ex 1.3**, les trois exercices d’application. Le module 1 de **Résultats attendus** permet de vérifier chaque réponse.',
  'Pour ce chapitre : exportez **ventes**, **produits** et **clients** en CSV (UTF-8) et chargez-les comme tables dans PostgreSQL ou MySQL. Le module 2 de **Résultats attendus** donne la réponse de chaque requête.',
  'Pour ce chapitre : importez **ventes**, **produits**, **clients** et **calendrier** dans Power BI, puis reliez-les. Le module 3 de **Résultats attendus** donne les valeurs que vos mesures doivent afficher.',
  'Pour ce chapitre : la feuille **ventes_brutes**, exportée en CSV (séparateur « ; », UTF-8), est le fichier d’entrée de votre job. Le module 4 de **Résultats attendus** compte les lignes à rejeter ou à corriger.',
  'Pour ce chapitre : toutes les données (**ventes**, **produits**, **clients**, **calendrier**, **ventes_brutes**), la trame de la feuille **Projet** et les repères chiffrés du module 5 de **Résultats attendus**.',
];

/** Lien vers le classeur d'exercices, en tête de l'exemple, pour les formations qui en ont un. */
function workbookNote(formation: Formation, index: number): string {
  const slug = slugify(formation.title);
  const [file] = courseFiles(slug);
  const use = workbookUse[index];
  if (!file || !use) return '';
  return `## Classeur d’exercices\n\n[Télécharger : ${file.title}](${courseFileUrl(slug, file.name)})\n\n${use} La feuille **Lisez-moi** en donne le mode d’emploi.`;
}

/** Leçon « Exemple » d'un chapitre sans le classeur : le texte généré auparavant. */
function exampleBase(formation: Formation, index: number): string {
  const chapter = chapters[formation.domain][formation.level][index]!;
  const kit = examples[formation.domain][formation.level]?.[index];
  return kit ? kitContent(kit, chapter[3]) : basicExample(chapter);
}

/** Contenu de la leçon « Exemple » d'un chapitre. */
function exampleContent(formation: Formation, index: number): string {
  const note = workbookNote(formation, index);
  return note ? `${note}\n\n${exampleBase(formation, index)}` : exampleBase(formation, index);
}

const FORMER_TEST_TEXT = 'Il faut au moins **70 %** de bonnes réponses pour valider ce test.';
const TEST_TEXT = `${FORMER_TEST_TEXT} Il porte sur toutes les notions des essentiels du chapitre.`;

/** Questions du chapitre, complétées par une question pour chaque notion essentielle. */
function chapterQuestions(formation: Formation, index: number): Question[] {
  const [, , , , written] = chapters[formation.domain][formation.level][index]!;
  return [...written, ...questionsFrom(essentials[formation.domain][formation.level][index]!)];
}

/** Les signes ayant un sens en Markdown sont affichés tels quels dans les tableaux. */
const cell = (text: string) => text.replace(/[\\|*_<>[\]`#~]/g, '\\$&');

/** Transforme un aide-mémoire en tableaux Markdown, un par groupe. */
export function essentialsMarkdown(sheet: string): string {
  const blocks: string[] = [];
  for (const line of sheet
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)) {
    if (line.startsWith('# ')) {
      blocks.push(`### ${cell(line.slice(2))}\n\n| Notion | À retenir |\n| --- | --- |`);
      continue;
    }
    const [term, ...rest] = line.split(' :: ');
    blocks[blocks.length - 1] += `\n| **${cell(term!)}** | ${cell(rest.join(' :: '))} |`;
  }
  return blocks.join('\n\n');
}

/** Leçon « Comprendre » sans l'aide-mémoire, telle qu'elle était générée auparavant. */
const basicTheory = ([intro, points]: Chapter) =>
  `${intro}\n\n## L’essentiel\n\n${points.map((point) => `- ${point}`).join('\n')}`;

/** Leçon avec le seul aide-mémoire, telle qu'elle était générée avant les cours détaillés. */
export const summaryTheory = (chapter: Chapter, sheet: string) =>
  `${basicTheory(chapter)}\n\n## Tous les essentiels\n\n${essentialsMarkdown(sheet)}`;

const partsMarkdown = (parts: Part[]) =>
  parts
    .map(({ code, lines }) =>
      code ? `~~~\n${lines.join('\n')}\n~~~` : lines.map(cell).join('\n\n'),
    )
    .join('\n\n');

/** Le cours : chaque notion de l'aide-mémoire expliquée, groupe par groupe. */
function lessonsMarkdown(sheet: string, course: ChapterCourse): string {
  const blocks = ['## Le cours'];
  let group = '';
  for (const notion of parseNotions(sheet)) {
    if (notion.group !== group) {
      group = notion.group;
      blocks.push(`### ${cell(group)}`);
    }
    const parts = course.notions.get(notion.term);
    // La phrase « À retenir » est celle que le test demande de reconnaître.
    if (parts) {
      blocks.push(
        `#### ${cell(notion.term)}\n\n**À retenir :** ${cell(notion.description)}\n\n${partsMarkdown(parts)}`,
      );
    }
  }
  const numbered = (pick: (exercise: Exercise) => Part[]) =>
    course.exercises.map(
      (exercise, i) => `### Exercice ${i + 1}\n\n${partsMarkdown(pick(exercise))}`,
    );
  blocks.push('## Exercices d’application', ...numbered((e) => e.question));
  blocks.push('## Corrigés des exercices', ...numbered((e) => e.answer));
  return blocks.join('\n\n');
}

/** Contenu de la leçon « Comprendre » : introduction, cours, exercices et aide-mémoire. */
function fullTheory(formation: Formation, index: number): string {
  const chapter = chapters[formation.domain][formation.level][index]!;
  const sheet = essentials[formation.domain][formation.level][index]!;
  const course = courseText(formation.domain, formation.level)[index]!;
  return [
    basicTheory(chapter),
    lessonsMarkdown(sheet, course),
    `## Tous les essentiels\n\n${essentialsMarkdown(sheet)}`,
  ].join('\n\n');
}

export const totalHours = (formation: Formation) =>
  formation.themes.reduce((total, [, hours]) => total + hours, 0);

const TEST_MINUTES = 20;
const FINAL_MINUTES = 30;
const FINAL_TITLE = 'Test final de la formation';
/** Titre du test final avant l'ajout des chapitres détaillés. */
const FORMER_FINAL_TITLE = 'Quiz de validation';

const COMMON = `### Déroulement

- Pratique dominante : environ 70 % de travaux pratiques
- Séances de 3 heures, 2 à 3 par semaine, ou format intensif
- Un mini-projet termine la formation

### Évaluation

- Exercices pratiques pendant les séances (50 %)
- Mini-projet final (50 %)
- Attestation de fin de module avec 80 % de présence minimum et une note supérieure ou égale à 10/20`;

/** La première réponse listée est la bonne : sa place est répartie d'une question à l'autre. */
function quizLesson(
  title: string,
  durationMinutes: number,
  questions: Question[],
  shift: number,
  content = FORMER_TEST_TEXT,
): LessonInput {
  return {
    title,
    type: 'QUIZ',
    durationMinutes,
    content,
    questions: questions.map(([prompt, good, bad, explanation], index) => {
      const choices = bad.map((label) => ({ label, isCorrect: false }));
      choices.splice((index + shift) % (bad.length + 1), 0, { label: good, isCorrect: true });
      return { prompt, explanation, choices };
    }),
  };
}

/** Leçons d'étude d'un chapitre : explications, ateliers s'ils sont rédigés, puis exemple. */
function studyLessons(formation: Formation, index: number, study: number): LessonInput[] {
  const [title] = formation.themes[index]!;
  const detail = detailedModule(formation.domain, formation.level, index);
  // Environ 70 % de pratique.
  const theory = detail?.theoryMinutes ?? Math.round((study * 0.3) / 5) * 5;
  const reading = (name: string, durationMinutes: number, content: string): LessonInput => ({
    title: name,
    type: 'READING',
    durationMinutes,
    content,
  });
  const example = exampleContent(formation, index);
  const lessons = [
    reading(`Comprendre : ${title}`, theory, fullTheory(formation, index)),
    ...(detail?.workshops.map((w) => reading(w.title, w.minutes, w.content)) ?? []),
    reading(
      `Exemple : ${title}`,
      detail?.example.minutes ?? study - theory,
      detail ? `${example}\n\n${detail.example.content}` : example,
    ),
  ];
  const planned = lessons.reduce((total, lesson) => total + lesson.durationMinutes, 0);
  if (planned !== study) {
    throw new Error(`« ${title} » dure ${planned} min au lieu de ${study}.`);
  }
  return lessons;
}

/**
 * Un module par thème : des leçons d'étude puis un test. Leurs durées (et celle du test
 * final dans le dernier module) totalisent exactement les heures du programme.
 */
export function modulesOf(formation: Formation) {
  return formation.themes.map(([title, hours, topics], index) => {
    const last = index === formation.themes.length - 1;
    const study = hours * 60 - TEST_MINUTES - (last ? FINAL_MINUTES : 0);
    const lessons: LessonInput[] = [
      ...studyLessons(formation, index, study),
      quizLesson(
        `Test : ${title}`,
        TEST_MINUTES,
        chapterQuestions(formation, index),
        index,
        TEST_TEXT,
      ),
    ];
    if (last) lessons.push(quizLesson(FINAL_TITLE, FINAL_MINUTES, formation.quiz, 0));
    return { title, description: topics.join(' · '), lessons };
  });
}

/** Texte des leçons tel qu'il était généré avant les chapitres détaillés. */
const formerContent = (topics: string[]) =>
  `## Au programme\n\n${topics.map((topic) => `- ${topic}`).join('\n')}`;

function lessonData(input: LessonInput, position: number) {
  const { questions, videoUrl, ...lesson } = lessonSchema.parse(input);
  return {
    ...lesson,
    videoUrl: videoUrl || null,
    position,
    questions: {
      create: questions.map(({ choices, ...question }, q) => ({
        ...question,
        position: q + 1,
        choices: { create: choices.map((choice, c) => ({ ...choice, position: c + 1 })) },
      })),
    },
  };
}

/**
 * Complète les chapitres restés à leur état initial (une seule leçon « Au programme »).
 * La leçon existante devient « Comprendre » : sa progression chez les inscrits est
 * conservée. Un chapitre modifié à la main n'est pas touché.
 */
async function enrichCourse(db: PrismaClient, formation: Formation, courseId: number) {
  const modules = await db.module.findMany({
    where: { courseId },
    include: { lessons: { orderBy: [{ position: 'asc' }, { id: 'asc' }] } },
  });
  const planned = modulesOf(formation);
  let enriched = 0;

  for (const [index, [title, , topics]] of formation.themes.entries()) {
    const module = modules.find((m) => m.title === title);
    if (!module) continue;
    const [first, ...others] = module.lessons;
    const untouched =
      first?.title === title &&
      first.content === formerContent(topics) &&
      others.every((lesson) => lesson.type === 'QUIZ' && lesson.title === FORMER_FINAL_TITLE);
    if (!untouched) continue;

    const [theory, example, test] = planned[index]!.lessons;
    await db.$transaction(async (tx) => {
      await tx.lesson.update({
        where: { id: first.id },
        data: {
          title: theory!.title,
          content: theory!.content,
          durationMinutes: theory!.durationMinutes,
          position: 1,
        },
      });
      for (const [offset, input] of [example!, test!].entries()) {
        await tx.lesson.create({ data: { ...lessonData(input, offset + 2), moduleId: module.id } });
      }
      for (const final of others) {
        await tx.lesson.update({
          where: { id: final.id },
          data: { title: FINAL_TITLE, position: 4 },
        });
      }
      await tx.course.update({ where: { id: courseId }, data: { updatedAt: new Date() } });
    });
    enriched += 1;
  }
  return enriched;
}

const fingerprint = (content: string) => createHash('sha256').update(content).digest('hex');

/** Empreintes des cours générés par les versions précédentes (un fichier par version). */
const formerLessons = new Set<string>(
  JSON.parse(readFileSync(new URL('./versions/lecons-v1.json', import.meta.url), 'utf8')),
);

/** Complète ou actualise les leçons « Comprendre » restées telles qu'elles étaient générées. */
async function addLessons(db: PrismaClient, formation: Formation, courseId: number) {
  let completed = 0;
  for (const [index, [title]] of formation.themes.entries()) {
    const chapter = chapters[formation.domain][formation.level][index]!;
    const sheet = essentials[formation.domain][formation.level][index]!;
    const former = [basicTheory(chapter), summaryTheory(chapter, sheet)];
    const lessons = await db.lesson.findMany({
      where: { module: { courseId, title }, title: `Comprendre : ${title}` },
      select: { id: true, content: true },
    });
    for (const { id, content } of lessons) {
      // Une leçon retouchée à la main ne ressemble à aucune version générée.
      if (!former.includes(content) && !formerLessons.has(fingerprint(content))) continue;
      const next = fullTheory(formation, index);
      if (next === content) continue;
      await db.lesson.update({ where: { id }, data: { content: next } });
      completed += 1;
    }
  }
  if (completed) {
    await db.course.update({ where: { id: courseId }, data: { updatedAt: new Date() } });
  }
  return completed;
}

/**
 * Met à niveau les exemples (onglets et fichiers) et les tests (toutes les notions),
 * seulement s'ils sont restés tels qu'ils avaient été générés.
 */
async function upgradeChapters(db: PrismaClient, formation: Formation, courseId: number) {
  let examplesDone = 0;
  let testsDone = 0;
  for (const [index, [title]] of formation.themes.entries()) {
    const chapter = chapters[formation.domain][formation.level][index]!;
    const inChapter = { module: { courseId, title } };

    const next = exampleContent(formation, index);
    if (next !== basicExample(chapter)) {
      const { count } = await db.lesson.updateMany({
        where: { ...inChapter, title: `Exemple : ${title}`, content: basicExample(chapter) },
        data: { content: next },
      });
      examplesDone += count;
    }

    const test = await db.lesson.findFirst({
      where: { ...inChapter, title: `Test : ${title}`, type: 'QUIZ', content: FORMER_TEST_TEXT },
      include: { questions: { orderBy: { position: 'asc' }, select: { prompt: true } } },
    });
    const written = chapter[4].map(([prompt]) => prompt);
    if (test && test.questions.map((q) => q.prompt).join('\n') === written.join('\n')) {
      const input = quizLesson(
        test.title,
        TEST_MINUTES,
        chapterQuestions(formation, index),
        index,
        TEST_TEXT,
      );
      const { questions } = lessonData(input, test.position);
      // La leçon est conservée : une validation déjà obtenue reste acquise.
      await db.$transaction([
        db.question.deleteMany({ where: { lessonId: test.id } }),
        db.lesson.update({ where: { id: test.id }, data: { content: TEST_TEXT, questions } }),
      ]);
      testsDone += 1;
    }
  }
  if (examplesDone || testsDone) {
    await db.course.update({ where: { id: courseId }, data: { updatedAt: new Date() } });
  }
  return { examplesDone, testsDone };
}

/**
 * Ajoute le lien du classeur d'exercices à l'exemple de chaque chapitre, tant que celui-ci est
 * resté tel qu'il avait été généré sans lui.
 */
async function attachFiles(db: PrismaClient, formation: Formation, courseId: number) {
  let attached = 0;
  for (const [index, [title]] of formation.themes.entries()) {
    if (!workbookNote(formation, index)) continue;
    const { count } = await db.lesson.updateMany({
      where: {
        module: { courseId, title },
        title: `Exemple : ${title}`,
        content: exampleBase(formation, index),
      },
      data: { content: exampleContent(formation, index) },
    });
    attached += count;
  }
  if (attached) {
    await db.course.update({ where: { id: courseId }, data: { updatedAt: new Date() } });
  }
  return attached;
}

/**
 * Ajoute les ateliers d'un module développé depuis, si ses leçons sont restées telles qu'elles
 * avaient été générées. Les leçons existantes sont conservées, avec la progression acquise.
 */
async function developModules(db: PrismaClient, formation: Formation, courseId: number) {
  let developed = 0;
  for (const [index, [title]] of formation.themes.entries()) {
    if (!detailedModule(formation.domain, formation.level, index)) continue;
    const planned = modulesOf(formation)[index]!.lessons;
    const module = await db.module.findFirst({
      where: { courseId, title },
      include: { lessons: { orderBy: [{ position: 'asc' }, { id: 'asc' }] } },
    });
    const theory = module?.lessons.find((l) => l.title === `Comprendre : ${title}`);
    const example = module?.lessons.find((l) => l.title === `Exemple : ${title}`);
    const generated =
      theory?.content === fullTheory(formation, index) &&
      example?.content === exampleContent(formation, index);
    if (!module || !generated) continue;

    const study = planned.filter((lesson) => lesson.type === 'READING');
    const workshops = study.slice(1, -1);
    const kept = [
      [theory, study[0]!],
      [example, study.at(-1)!],
    ] as const;
    await db.$transaction(async (tx) => {
      for (const [lesson, input] of kept) {
        await tx.lesson.update({
          where: { id: lesson.id },
          data: { content: input.content, durationMinutes: input.durationMinutes },
        });
      }
      const added: { id: number }[] = [];
      for (const input of workshops) {
        added.push(
          await tx.lesson.create({ data: { ...lessonData(input, 0), moduleId: module.id } }),
        );
      }
      // Les ateliers se placent entre « Comprendre » et « Exemple » ; le reste suit.
      const order = module.lessons.flatMap((lesson) =>
        lesson.id === theory.id ? [lesson, ...added] : [lesson],
      );
      for (const [position, { id }] of order.entries()) {
        await tx.lesson.update({ where: { id }, data: { position: position + 1 } });
      }
      await tx.course.update({ where: { id: courseId }, data: { updatedAt: new Date() } });
    });
    developed += 1;
  }
  return developed;
}

export async function importCatalogue(db: PrismaClient, instructorId: number) {
  const categoryIds = new Map<string, number>();
  for (const name of Object.values(domains)) {
    const category = await db.category.upsert({
      where: { slug: slugify(name) },
      create: { name, slug: slugify(name) },
      update: {},
    });
    categoryIds.set(name, category.id);
  }

  let created = 0;
  let enriched = 0;
  let completed = 0;
  let upgradedExamples = 0;
  let upgradedTests = 0;
  let developed = 0;
  let attached = 0;
  for (const [order, formation] of formations.entries()) {
    const slug = slugify(formation.title);
    const existing = await db.course.findUnique({ where: { slug }, select: { id: true } });
    if (existing) {
      enriched += await enrichCourse(db, formation, existing.id);
      completed += await addLessons(db, formation, existing.id);
      const upgraded = await upgradeChapters(db, formation, existing.id);
      upgradedExamples += upgraded.examplesDone;
      upgradedTests += upgraded.testsDone;
      developed += await developModules(db, formation, existing.id);
      attached += await attachFiles(db, formation, existing.id);
      continue;
    }
    const category = domains[formation.domain];
    const hours = totalHours(formation);

    await db.course.create({
      data: {
        slug,
        title: formation.title,
        subtitle: formation.subtitle,
        description: `${formation.objective}\n\n${COMMON}`,
        level: formation.level,
        outcomes: formation.outcomes,
        skills: formation.tools,
        prerequisites: formation.prerequisites,
        deliverable: formation.deliverable,
        sessionCount: Math.round(hours / SESSION_HOURS),
        published: true,
        instructorId,
        categoryId: categoryIds.get(category)!,
        searchText: searchText([formation.title, formation.subtitle, category, ...formation.tools]),
        createdAt: new Date(Date.now() - (formations.length - order) * 1000),
        modules: {
          create: modulesOf(formation).map((module, moduleIndex) => ({
            title: module.title,
            description: module.description,
            // Tarif du syllabus, modifiable module par module dans le studio.
            hourlyRateAr: PRICE_PER_HOUR_AR,
            position: moduleIndex + 1,
            lessons: { create: module.lessons.map((input, i) => lessonData(input, i + 1)) },
          })),
        },
      },
    });
    created += 1;
  }
  return {
    created,
    skipped: formations.length - created,
    enriched,
    lessons: completed,
    examples: upgradedExamples,
    tests: upgradedTests,
    developed,
    files: attached,
  };
}
