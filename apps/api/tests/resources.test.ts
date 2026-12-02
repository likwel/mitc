import ExcelJS from 'exceljs';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { defects, mess, sales, totals } from '../src/features/resources/analyst-data.js';
import { buildAnalystWorkbook } from '../src/features/resources/analyst-workbook.js';
import { ANALYST_BEGINNER, XLSX_TYPE } from '../src/features/resources/resources.js';
import { importCatalogue } from '../src/seed/catalogue.js';
import { slugify } from '../src/lib/text.js';
import { app, db, resetDatabase, signIn } from './helpers.js';

beforeEach(resetDatabase);
afterAll(() => db.$disconnect());

const slug = slugify(ANALYST_BEGINNER);
const file = `/api/courses/${slug}/files/data-analyst-debutant.xlsx`;

async function open(buffer: Buffer) {
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(buffer as unknown as ExcelJS.Buffer);
  return book;
}

describe('classeur du Data Analyst débutant', () => {
  it('réunit une feuille de données par notion et une feuille par exercice', async () => {
    const book = await open(await buildAnalystWorkbook());
    expect(book.worksheets.map((s) => s.name)).toEqual([
      'Lisez-moi',
      'ventes',
      'produits',
      'clients',
      'calendrier',
      'ventes_brutes',
      'Ex 1.1',
      'Ex 1.2',
      'Ex 1.3',
      'Résultats attendus',
      'Projet',
    ]);
    // Des tableaux nommés : les formules du cours (ventes[montant]) fonctionnent telles quelles.
    const tables = Object.fromEntries(
      ['ventes', 'produits', 'clients', 'calendrier', 'ventes_brutes'].map((name) => [
        name,
        book
          .getWorksheet(name)!
          .getTables()
          .map((t) => (t as unknown as { name: string }).name),
      ]),
    );
    expect(tables).toEqual({
      ventes: ['ventes'],
      produits: ['produits'],
      clients: ['clients'],
      calendrier: ['calendrier'],
      ventes_brutes: ['ventes_brutes'],
    });
    // Les colonnes des exemples du cours : date, ville, code, montant ; code, nom, prix.
    const header = (name: string) =>
      (book.getWorksheet(name)!.getRow(1).values as ExcelJS.CellValue[]).slice(1);
    expect(header('ventes')).toEqual([
      'id',
      'date',
      'ville',
      'code',
      'client_id',
      'quantite',
      'montant',
      'canal',
    ]);
    expect(header('produits')).toEqual(['code', 'nom', 'categorie', 'prix']);
    expect(book.getWorksheet('ventes')!.rowCount).toBe(sales.length + 1);
  });

  it('couvre les cinq modules, avec une réponse pour chaque exercice du cours', async () => {
    const book = await open(await buildAnalystWorkbook());
    const sheet = book.getWorksheet('Résultats attendus')!;
    const text = sheet
      .getSheetValues()
      .flat()
      .map((value) => (typeof value === 'string' ? value : ''))
      .join('\n');
    for (const module of [1, 2, 3, 4, 5]) expect(text).toContain(`Module ${module} ·`);
    // Les trois exercices d'Excel, les requêtes, mesures et jobs du cours.
    for (const ref of [
      'Ex 1.1',
      'Ex 1.2',
      'Ex 1.3',
      'M2-1',
      'M2-2',
      'M2-3',
      'M3-1',
      'M3-2',
      'M4-2',
      'M5-9',
    ]) {
      expect(text, ref).toContain(ref);
    }
    expect(text).toContain('Toamasina explique');
    // Chaque formule enregistre son résultat : un logiciel qui ne recalcule pas l'affiche.
    let formulas = 0;
    sheet.eachRow((row) =>
      row.eachCell((cell) => {
        if (cell.type !== ExcelJS.ValueType.Formula) return;
        formulas += 1;
        expect((cell.value as { result?: unknown }).result, cell.address).toBeDefined();
      }),
    );
    expect(formulas).toBeGreaterThan(80);
  });

  it('donne des résultats qui se recalculent depuis les mêmes lignes', async () => {
    const book = await open(await buildAnalystWorkbook());
    const sheet = book.getWorksheet('Résultats attendus')!;
    const result = (ref: string) => {
      const row = sheet.getColumn(1).values as ExcelJS.CellValue[];
      const line = row.findIndex((value) => value === ref);
      return (sheet.getCell(line, 4).value as { result: number }).result;
    };
    expect(result('M1-5')).toBe(totals.revenue);
    expect(result('M1-4')).toBe(sales.length);
    expect(result('M1-6')).toBe(totals.byCity.get('Toamasina'));
    expect(result('M3-1')).toBe(totals.distinctClients);
    const t2 = totals.byQuarter(2);
    const t3 = totals.byQuarter(3);
    expect(result('M5-4')).toBeCloseTo((t3 - t2) / t2, 10);
    // L'histoire du mini-projet est vraie : la baisse existe, et Toamasina en porte l'essentiel.
    expect(t3).toBeLessThan(t2);
    const toamasina = totals.byQuarter(3, 'Toamasina') - totals.byQuarter(2, 'Toamasina');
    expect(toamasina / (t3 - t2)).toBeGreaterThan(0.75);
  });

  it('cache dans le fichier brut exactement les défauts annoncés', () => {
    const rows = mess;
    const count = (test: (row: (typeof rows)[number]) => boolean) => rows.filter(test).length;
    expect(count((r) => typeof r.montant === 'number' && r.montant < 0)).toBe(
      defects.negatifs.rows,
    );
    expect(count((r) => r.montant === null)).toBe(defects.vides.rows);
    expect(count((r) => typeof r.montant === 'string')).toBe(defects.montantsTexte.rows);
    expect(count((r) => typeof r.date === 'string')).toBe(defects.datesTexte.rows);
    expect(count((r) => /Ã/.test(r.client))).toBe(defects.accents.rows);
    expect(count((r) => r.code !== r.code.trim() || r.code !== r.code.toUpperCase())).toBe(
      defects.codes.rows,
    );
    const key = (r: (typeof rows)[number]) => JSON.stringify({ ...r, ligne: 0 });
    expect(rows.length - new Set(rows.map(key)).size).toBe(defects.doublons.rows);
  });

  it('est le même à chaque construction', async () => {
    const read = async () => {
      const book = await open(await buildAnalystWorkbook());
      return book.worksheets.map((s) => JSON.stringify(s.getSheetValues()));
    };
    expect(await read()).toEqual(await read());
  });
});

describe('téléchargement du classeur', () => {
  async function scenario() {
    const teacher = await signIn('INSTRUCTOR');
    await importCatalogue(db, teacher.id);
    const course = await db.course.findUniqueOrThrow({ where: { slug } });
    return { teacher, course };
  }

  it('est réservé aux inscrits, au formateur et aux administrateurs', async () => {
    const { teacher, course } = await scenario();
    const student = await signIn('STUDENT');
    await request(app).get(file).expect(401);
    await student.agent.get(file).expect(403);

    await student.agent.post(`/api/courses/${slug}/enroll`).expect(201);
    const answer = await student.agent
      .get(file)
      .buffer(true)
      .parse((res, done) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => done(null, Buffer.concat(chunks)));
      })
      .expect(200);
    expect(answer.headers['content-type']).toContain(XLSX_TYPE);
    expect(answer.headers['content-disposition']).toContain('data-analyst-debutant.xlsx');
    // Un vrai classeur : une archive ZIP, relue sans erreur.
    expect(answer.body.subarray(0, 2).toString()).toBe('PK');
    expect((await open(answer.body)).worksheets).toHaveLength(11);

    await teacher.agent.get(file).expect(200);
    const admin = await signIn('ADMIN');
    await admin.agent.get(file).expect(200);
    const another = await signIn('INSTRUCTOR', 'autre@test.local');
    await another.agent.get(file).expect(403);
    await student.agent.get(`/api/courses/${slug}/files/inconnu.xlsx`).expect(404);
    await student.agent.get('/api/courses/inconnue/files/data-analyst-debutant.xlsx').expect(404);
    // Une formation sans classeur n'en sert aucun.
    const other = await db.course.findFirstOrThrow({ where: { id: { not: course.id } } });
    await student.agent
      .get(`/api/courses/${other.slug}/files/data-analyst-debutant.xlsx`)
      .expect(404);
  });

  it('est annoncé dans le lecteur de la formation, et d’elle seule', async () => {
    const { course } = await scenario();
    const student = await signIn('STUDENT');
    await student.agent.post(`/api/courses/${slug}/enroll`).expect(201);
    const outline = await student.agent.get(`/api/learn/${slug}`).expect(200);
    expect(outline.body.files).toEqual([
      expect.objectContaining({ name: 'data-analyst-debutant.xlsx', title: expect.any(String) }),
    ]);
    const other = await db.course.findFirstOrThrow({ where: { id: { not: course.id } } });
    await student.agent.post(`/api/courses/${other.slug}/enroll`).expect(201);
    expect((await student.agent.get(`/api/learn/${other.slug}`)).body.files).toEqual([]);
  });

  it('est proposé dans l’exemple de chaque chapitre, sans toucher aux retouches', async () => {
    const { teacher, course } = await scenario();
    const examples = await db.lesson.findMany({
      where: { module: { courseId: course.id }, title: { startsWith: 'Exemple : ' } },
      orderBy: { module: { position: 'asc' } },
    });
    expect(examples).toHaveLength(5);
    for (const lesson of examples) {
      expect(lesson.content).toContain(`](${file})`);
      expect(lesson.content).toContain('## Exemple');
    }
    // Retour à l'état d'avant le classeur ; la dernière leçon a été retouchée à la main.
    const base = (content: string) => content.slice(content.indexOf('\n\n## Exemple') + 2);
    for (const lesson of examples.slice(0, 4)) {
      await db.lesson.update({ where: { id: lesson.id }, data: { content: base(lesson.content) } });
    }
    await db.lesson.update({ where: { id: examples[4]!.id }, data: { content: 'Mon exemple' } });

    // Les exemples sans code d'exemple passent par la mise à niveau des exemples.
    const done = await importCatalogue(db, teacher.id);
    expect(done.files + done.examples).toBe(4);
    const after = await db.lesson.findMany({ where: { id: { in: examples.map((l) => l.id) } } });
    for (const lesson of examples.slice(0, 4)) {
      expect(after.find((l) => l.id === lesson.id)!.content).toBe(lesson.content);
    }
    expect(after.find((l) => l.id === examples[4]!.id)!.content).toBe('Mon exemple');
    expect(await importCatalogue(db, teacher.id)).toMatchObject({ files: 0 });
  });
});
