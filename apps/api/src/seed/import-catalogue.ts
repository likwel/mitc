/**
 * Ajoute les formations manquantes à une base existante.
 * Usage : npm run db:catalogue -- adresse-du-formateur@exemple.mg
 */
import { db } from '../db.js';
import { importCatalogue } from './catalogue.js';

const email = process.argv[2]?.trim().toLowerCase();

try {
  const owner = email ? await db.user.findUnique({ where: { email } }) : null;
  if (!owner || owner.role === 'STUDENT') {
    console.error(
      'Indiquez l’adresse d’un formateur ou d’un administrateur existant :\n' +
        '  npm run db:catalogue -- formateur@exemple.mg',
    );
    process.exitCode = 1;
  } else {
    const result = await importCatalogue(db, owner.id);
    console.log(
      `Catalogue : ${result.created} formation(s) ajoutée(s), ${result.skipped} déjà présente(s), ` +
        `${result.enriched} chapitre(s) complété(s), ${result.lessons} cours ajouté(s) ou actualisé(s), ` +
        `${result.examples} exemple(s) et ${result.tests} test(s) mis à niveau, ` +
        `${result.developed} module(s) développé(s) en ateliers, ` +
        `${result.files} exemple(s) reliés à leur classeur.`,
    );
  }
} finally {
  await db.$disconnect();
}
