import { LEVELS, lessonSchema, questionSchema } from '@formeo/shared';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import {
  chapters,
  essentials,
  examples,
  formations,
  importCatalogue,
  modulesOf,
  summaryTheory,
  totalHours,
} from '../src/seed/catalogue.js';
import { courseText } from '../src/seed/cours.js';
import { domains } from '../src/seed/format.js';
import { detailedModule, timedMinutes } from '../src/seed/modules.js';
import { hide, parseNotions } from '../src/seed/questions.js';
import { app, db, resetDatabase, signIn } from './helpers.js';

beforeEach(resetDatabase);
afterAll(() => db.$disconnect());

type GeneratedModule = ReturnType<typeof modulesOf>[number];

/** Les leçons d'un module par leur rôle : un module développé a des ateliers en plus. */
function roles({ lessons }: GeneratedModule) {
  const named = (start: string) => lessons.find((lesson) => lesson.title.startsWith(start));
  return {
    theory: lessons[0]!,
    example: named('Exemple : ')!,
    test: named('Test : ')!,
    final: named('Test final'),
  };
}

describe('catalogue de formations', () => {
  it('propose une formation par domaine et par niveau', () => {
    const pairs = formations.map((f) => `${f.domain}:${f.level}`);
    expect(new Set(pairs).size).toBe(Object.keys(domains).length * LEVELS.length);
    expect(pairs).toHaveLength(20);
    for (const formation of formations) {
      // Des séances entières de 3 h.
      expect(totalHours(formation) % 3, formation.title).toBe(0);
    }
  });

  it('donne à chaque chapitre des explications, un exemple et un test', () => {
    for (const formation of formations) {
      expect(chapters[formation.domain][formation.level], formation.title).toHaveLength(
        formation.themes.length,
      );
      for (const [index, module] of modulesOf(formation).entries()) {
        const { theory, example, test, final } = roles(module);
        expect(theory!.content).toContain('## L’essentiel');
        expect(example!.content).toContain('## Exemple');
        expect(test!.questions!.length).toBeGreaterThanOrEqual(2);
        expect(!!final).toBe(index === formation.themes.length - 1);
        // La durée du module reste exactement celle du programme.
        const minutes = module.lessons.reduce((t, l) => t + l.durationMinutes, 0);
        expect(minutes, module.title).toBe(formation.themes[index]![1] * 60);
      }
    }
  });

  it('fournit un aide-mémoire complet à chaque chapitre', () => {
    for (const formation of formations) {
      const sheets = essentials[formation.domain][formation.level];
      expect(sheets, formation.title).toHaveLength(formation.themes.length);
      for (const [index, sheet] of sheets.entries()) {
        const lines = sheet.split('\n').filter((line) => line.trim());
        expect(lines[0], formation.title).toMatch(/^# /);
        const notions = lines.filter((line) => !line.startsWith('# '));
        // Chaque notion est expliquée.
        for (const line of notions) expect(line).toContain(' :: ');
        expect(notions.length, formation.themes[index]![0]).toBeGreaterThanOrEqual(6);
      }
    }
    const excel = modulesOf(formations.find((f) => f.domain === 'analyst')!)[0]!.lessons[0]!;
    expect(excel.content).toContain('| **RECHERCHEX** |');
    expect(excel.content).toContain('\\#N/A');
  });

  it('donne à chaque notion de chaque module son cours, puis des exercices corrigés', () => {
    for (const formation of formations) {
      const written = courseText(formation.domain, formation.level);
      expect(written, formation.title).toHaveLength(formation.themes.length);
      for (const [index, module] of modulesOf(formation).entries()) {
        const where = `${formation.title} › ${module.title}`;
        const notions = parseNotions(essentials[formation.domain][formation.level][index]!);
        const { notions: lessons, exercises } = written[index]!;
        // Ni notion oubliée, ni cours qui ne correspond à aucune notion.
        expect([...lessons.keys()].sort(), where).toEqual(
          [...new Set(notions.map((n) => n.term))].sort(),
        );
        for (const [term, parts] of lessons) {
          const text = parts.filter((part) => !part.code).flatMap((part) => part.lines);
          expect(text.join(' ').length, `${where} › ${term}`).toBeGreaterThanOrEqual(80);
        }
        expect(exercises.length, where).toBeGreaterThanOrEqual(3);
        for (const { question, answer } of exercises) {
          expect(question.length, where).toBeGreaterThan(0);
          expect(answer.length, where).toBeGreaterThan(0);
        }
        const [theory] = module.lessons;
        expect(theory!.content).toContain('## Le cours');
        expect(theory!.content).toContain('## Exercices d’application');
        expect(theory!.content).toContain('## Corrigés des exercices');
        for (const { lines, code } of [...lessons.values()].flat()) {
          if (code) for (const line of lines) expect(line, where).not.toContain('~~~');
        }
        // La leçon reste modifiable dans le studio.
        expect(lessonSchema.safeParse(theory).error?.issues, where).toBeUndefined();
      }
    }
  });

  it('enseigne dans le cours tout ce que les tests demandent', () => {
    // Sans la mise en forme : échappements, gras, code et apostrophes typographiques.
    const plain = (text: string) =>
      text
        .replace(/\\(?=[\\|*_<>[\]`#~])/g, '')
        .replace(/[`*]/g, '')
        .replace(/’/g, "'")
        .replace(/\s+/g, ' ')
        .toLowerCase();
    let checked = 0;
    for (const formation of formations) {
      const modules = modulesOf(formation);
      const courses = modules.map((module) =>
        plain(
          module.lessons
            .filter((lesson) => lesson.type !== 'QUIZ')
            .map((lesson) => lesson.content)
            .join('\n'),
        ),
      );
      const expectTaught = (text: string, answer: string, where: string) => {
        checked += 1;
        expect(text.includes(plain(answer).replace(/\.$/, '')), `${where} → ${answer}`).toBe(true);
      };
      for (const [index, module] of modules.entries()) {
        const title = `${formation.title} › ${module.title}`;
        const { test, final } = roles(module);
        // Chaque réponse d'un test de chapitre est enseignée dans ce chapitre.
        for (const question of test!.questions!) {
          const answer = question.choices.find((choice) => choice.isCorrect)!.label;
          expectTaught(courses[index]!, answer, `${title} : ${question.prompt}`);
        }
        // La définition reprise par le test est écrite sous la notion, dans le cours.
        for (const notion of parseNotions(essentials[formation.domain][formation.level][index]!)) {
          expectTaught(courses[index]!, `À retenir : ${notion.description}`, title);
        }
        // Le test final porte sur l'ensemble de la formation.
        for (const question of final?.questions ?? []) {
          const answer = question.choices.find((choice) => choice.isCorrect)!.label;
          expectTaught(courses.join(' '), answer, `${formation.title} : ${question.prompt}`);
        }
      }
    }
    expect(checked).toBeGreaterThan(2500);
  });

  it('actualise un cours généré auparavant, sans toucher aux retouches', async () => {
    const teacher = await signIn('INSTRUCTOR');
    await importCatalogue(db, teacher.id);
    const lesson = await db.lesson.findFirstOrThrow({
      where: { title: { startsWith: 'Comprendre : ' } },
      orderBy: { id: 'asc' },
    });
    // Une version précédente est reconnue à son empreinte ; un texte modifié ne l'est pas.
    await db.lesson.update({
      where: { id: lesson.id },
      data: { content: `${lesson.content}\n\nMa note` },
    });
    expect(await importCatalogue(db, teacher.id)).toMatchObject({ lessons: 0 });
  });

  it('ajoute le cours aux seules leçons restées telles quelles', async () => {
    const teacher = await signIn('INSTRUCTOR');
    await importCatalogue(db, teacher.id);
    const [first, second, third] = await db.lesson.findMany({
      where: { title: { startsWith: 'Comprendre : ' } },
      orderBy: { id: 'asc' },
      take: 3,
    });
    // Les deux états générés auparavant : sans aide-mémoire, puis sans cours.
    const formation = formations[0]!;
    const sheet = essentials[formation.domain][formation.level][1]!;
    const basic = first!.content.split('\n\n## Le cours')[0]!;
    const summary = summaryTheory(chapters[formation.domain][formation.level][1]!, sheet);
    await db.lesson.update({ where: { id: first!.id }, data: { content: basic } });
    await db.lesson.update({ where: { id: second!.id }, data: { content: summary } });
    await db.lesson.update({ where: { id: third!.id }, data: { content: 'Mon texte' } });

    expect(await importCatalogue(db, teacher.id)).toMatchObject({ lessons: 2 });
    for (const [lesson, content] of [
      [first, first!.content],
      [second, second!.content],
      [third, 'Mon texte'],
    ] as const) {
      expect((await db.lesson.findUniqueOrThrow({ where: { id: lesson!.id } })).content).toBe(
        content,
      );
    }
  });

  it('interroge dans chaque test toutes les notions du chapitre, sans donner la réponse', () => {
    for (const formation of formations) {
      for (const [index, module] of modulesOf(formation).entries()) {
        const sheet = essentials[formation.domain][formation.level][index]!;
        const notions = parseNotions(sheet);
        const questions = roles(module).test.questions!;
        const answers = questions.map((q) => q.choices.find((c) => c.isCorrect)!.label);
        for (const { term } of notions) expect(answers, module.title).toContain(term);
        expect(questions.length).toBeLessThanOrEqual(40);
        for (const question of questions) {
          expect(questionSchema.safeParse(question).success).toBe(true);
          expect(new Set(question.choices.map((c) => c.label)).size).toBe(question.choices.length);
        }
      }
    }
    expect(hide('RECHERCHEX', '=RECHERCHEX(clé; colonne)')).toBe('=…(clé; colonne)');
  });

  it('présente les exemples de code avec fichiers et aperçu', () => {
    let withFiles = 0;
    for (const formation of formations) {
      for (const [index, module] of modulesOf(formation).entries()) {
        const kit = examples[formation.domain][formation.level]?.[index];
        if (!kit) continue;
        withFiles += 1;
        const content = roles(module).example.content!;
        for (const [name, , code] of kit.files) {
          expect(content).toContain(`fichier=${name}\n`);
          expect(code, name).not.toContain('~~~');
        }
        expect(content).toMatch(/~~~apercu[ \w]*\n/);
        expect(content).toContain('### Explication');
      }
    }
    // Aucun exemple rédigé n'est orphelin.
    const written = Object.values(examples).flatMap((d) => Object.values(d).flatMap(Object.keys));
    expect(withFiles).toBe(written.length);
    expect(withFiles).toBeGreaterThanOrEqual(70);
  });

  it('met à niveau les anciens exemples et tests, sans toucher aux retouches', async () => {
    const teacher = await signIn('INSTRUCTOR');
    await importCatalogue(db, teacher.id);
    const formation = formations[0]!;
    const [, , example, exercise, written] = chapters[formation.domain][formation.level][0]!;
    const title = formation.themes[0]![0];
    const lesson = await db.lesson.findFirstOrThrow({ where: { title: `Exemple : ${title}` } });
    const quiz = await db.lesson.findFirstOrThrow({
      where: { title: `Test : ${title}` },
      include: { questions: { orderBy: { position: 'asc' } } },
    });
    const total = quiz.questions.length;
    // Retour à l'état précédent : exemple simple, test à deux questions.
    await db.lesson.update({
      where: { id: lesson.id },
      data: { content: `## Exemple\n\n${example}\n\n## À vous de jouer\n\n${exercise}` },
    });
    await db.question.deleteMany({
      where: { lessonId: quiz.id, prompt: { notIn: written.map(([prompt]) => prompt) } },
    });
    await db.lesson.update({
      where: { id: quiz.id },
      data: { content: 'Il faut au moins **70 %** de bonnes réponses pour valider ce test.' },
    });

    expect(await importCatalogue(db, teacher.id)).toMatchObject({ examples: 1, tests: 1 });
    expect(await db.question.count({ where: { lessonId: quiz.id } })).toBe(total);
    expect((await db.lesson.findUniqueOrThrow({ where: { id: lesson.id } })).content).toBe(
      lesson.content,
    );
    expect(await importCatalogue(db, teacher.id)).toMatchObject({ examples: 0, tests: 0 });
  });

  it('complète les anciens chapitres sans perdre la progression ni les retouches', async () => {
    const teacher = await signIn('INSTRUCTOR');
    await importCatalogue(db, teacher.id);
    const formation = formations[0]!;
    const course = await db.course.findFirstOrThrow({
      orderBy: { id: 'asc' },
      include: { modules: { orderBy: { position: 'asc' } } },
    });
    // Remet deux modules dans l'ancien état ; le second a été retouché à la main.
    const former: number[] = [];
    for (const [index, content] of [
      `## Au programme\n\n${formation.themes[0]![2].map((t) => `- ${t}`).join('\n')}`,
      'Mon propre cours',
    ].entries()) {
      const module = course.modules[index]!;
      await db.lesson.deleteMany({ where: { moduleId: module.id } });
      const lesson = await db.lesson.create({
        data: { moduleId: module.id, title: module.title, type: 'READING', position: 1, content },
      });
      former.push(lesson.id);
    }
    const student = await signIn('STUDENT');
    await student.agent.post(`/api/courses/${course.slug}/enroll`).expect(201);
    await student.agent.post(`/api/learn/${course.slug}/lessons/${former[0]}/complete`).expect(200);

    expect(await importCatalogue(db, teacher.id)).toMatchObject({ created: 0, enriched: 1 });
    const [first, second] = await Promise.all(
      course.modules
        .slice(0, 2)
        .map((m) =>
          db.lesson.findMany({ where: { moduleId: m.id }, orderBy: { position: 'asc' } }),
        ),
    );
    expect(first!.map((l) => l.type)).toEqual(['READING', 'READING', 'QUIZ']);
    expect(first![0]!.id).toBe(former[0]);
    expect(await db.lessonProgress.count({ where: { lessonId: former[0] } })).toBe(1);
    expect(second!.map((l) => l.content)).toEqual(['Mon propre cours']);
    expect(await importCatalogue(db, teacher.id)).toMatchObject({ enriched: 0 });
  });

  it('chronomètre chaque module développé, et corrige chacun de ses exercices', () => {
    let developed = 0;
    for (const formation of formations) {
      for (const [index, module] of modulesOf(formation).entries()) {
        const detail = detailedModule(formation.domain, formation.level, index);
        if (!detail) continue;
        developed += 1;
        const where = `${formation.title} › ${module.title}`;
        for (const { title, minutes, content } of [...detail.workshops, detail.example]) {
          // Les parties annoncées remplissent exactement la durée de la leçon.
          expect(timedMinutes(content), `${where} › ${title}`).toBe(minutes);
          const numbers = (kind: string) =>
            [...content.matchAll(new RegExp(`^### ${kind} (\\d+)`, 'gm'))].map((m) => m[1]);
          expect(numbers('Corrigé'), `${where} › ${title}`).toEqual(
            expect.arrayContaining(numbers('Exercice')),
          );
        }
        for (const lesson of module.lessons) {
          expect(lessonSchema.safeParse(lesson).error?.issues, where).toBeUndefined();
        }
      }
    }
    expect(developed).toBeGreaterThanOrEqual(1);
  });

  it('ajoute les ateliers à un module resté tel quel, sans perdre la progression', async () => {
    const teacher = await signIn('INSTRUCTOR');
    await importCatalogue(db, teacher.id);
    const formation = formations.find((f) => f.domain === 'web' && f.level === 'BEGINNER')!;
    const [title, hours] = formation.themes[1]!;
    const module = await db.module.findFirstOrThrow({
      where: { title, course: { title: formation.title } },
      include: { course: true, lessons: { orderBy: { position: 'asc' } } },
    });
    const full = module.lessons.map((l) => l.title);
    expect(full).toHaveLength(6);

    // Retour au module d'avant les ateliers : « Comprendre », « Exemple » et test.
    const [theory, ...rest] = module.lessons;
    const [example, test] = rest.slice(-2);
    await db.lesson.deleteMany({
      where: { moduleId: module.id, id: { notIn: [theory!.id, example!.id, test!.id] } },
    });
    const kit = example!.content.split('\n\n## 1. ')[0]!;
    await db.lesson.update({
      where: { id: example!.id },
      data: { content: kit, durationMinutes: 155, position: 2 },
    });
    await db.lesson.update({ where: { id: test!.id }, data: { position: 3 } });
    const student = await signIn('STUDENT');
    await student.agent.post(`/api/courses/${module.course.slug}/enroll`).expect(201);
    await student.agent
      .post(`/api/learn/${module.course.slug}/lessons/${theory!.id}/complete`)
      .expect(200);

    expect(await importCatalogue(db, teacher.id)).toMatchObject({ developed: 1 });
    const after = await db.lesson.findMany({
      where: { moduleId: module.id },
      orderBy: { position: 'asc' },
    });
    expect(after.map((l) => l.title)).toEqual(full);
    expect([after[0]!.id, after[4]!.id, after[5]!.id]).toEqual([theory!.id, example!.id, test!.id]);
    expect(after.reduce((t, l) => t + l.durationMinutes, 0)).toBe(hours * 60);
    expect(await db.lessonProgress.count({ where: { lessonId: theory!.id } })).toBe(1);
    // Rejoué, il n'ajoute rien ; une leçon retouchée à la main n'est pas touchée.
    expect(await importCatalogue(db, teacher.id)).toMatchObject({ developed: 0 });
    await db.lesson.deleteMany({
      where: { moduleId: module.id, title: { startsWith: 'Atelier' } },
    });
    await db.lesson.update({ where: { id: example!.id }, data: { content: 'Mon exemple' } });
    expect(await importCatalogue(db, teacher.id)).toMatchObject({ developed: 0 });
  });

  it('reprend les durées et les prix du syllabus pour le niveau débutant', async () => {
    const teacher = await signIn('INSTRUCTOR');
    await importCatalogue(db, teacher.id);

    const response = await request(app).get('/api/courses?level=BEGINNER&pageSize=48').expect(200);
    const beginners = [];
    for (const card of response.body.items) {
      // Le prix par heure est masqué par défaut ; la fiche garde le total estimatif.
      expect(card.price).toBeNull();
      const detail = (await request(app).get(`/api/courses/${card.slug}`)).body;
      beginners.push([card.durationMinutes / 60, card.sessionCount, detail.price.totalAr]);
    }
    expect(beginners).toEqual([
      [36, 12, 432_000],
      [30, 10, 360_000],
      [30, 10, 360_000],
      [30, 10, 360_000],
      [30, 10, 360_000],
    ]);
  });

  it('peut être rejoué sans doublon ni écrasement', async () => {
    const teacher = await signIn('INSTRUCTOR');
    expect(await importCatalogue(db, teacher.id)).toMatchObject({
      created: 20,
      skipped: 0,
      enriched: 0,
      lessons: 0,
    });
    const first = await db.course.findFirstOrThrow({ orderBy: { id: 'asc' } });
    await db.course.update({ where: { id: first.id }, data: { subtitle: 'Retouché' } });

    expect(await importCatalogue(db, teacher.id)).toMatchObject({
      created: 0,
      skipped: 20,
      enriched: 0,
      lessons: 0,
    });
    expect(await db.course.count()).toBe(20);
    expect((await db.course.findUniqueOrThrow({ where: { id: first.id } })).subtitle).toBe(
      'Retouché',
    );
  });

  it('enregistre le niveau expert et les réglages saisis dans le studio', async () => {
    const { agent } = await signIn('INSTRUCTOR');
    const category = await db.category.create({ data: { slug: 'data', name: 'Data' } });
    const created = await agent
      .post('/api/studio/courses')
      .send({
        title: 'Formation experte',
        subtitle: 'Un sous-titre assez long',
        categoryId: category.id,
        level: 'EXPERT',
      })
      .expect(201);
    const url = `/api/studio/courses/${created.body.id}`;
    await agent.patch(url).send({ sessionCount: -1 }).expect(400);
    const updated = await agent
      .patch(url)
      .send({ showPriceInLists: true, sessionCount: 10, prerequisites: 'Aucun' })
      .expect(200);
    expect(updated.body).toMatchObject({
      level: 'EXPERT',
      showPriceInLists: true,
      sessionCount: 10,
    });
  });
});
