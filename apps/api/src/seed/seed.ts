/**
 * Données de départ : comptes de démonstration et catalogue de formations.
 * Ne fait rien si la base contient déjà des utilisateurs, et refuse de s'exécuter en
 * production (mots de passe publics). En production : « npm run db:catalogue ».
 */
import { config } from '../config.js';
import { db } from '../db.js';
import { hashPassword } from '../features/auth/auth.service.js';
import { importCatalogue } from './catalogue.js';

const PASSWORD = 'formeo123';

async function main() {
  if (config.isProduction)
    throw new Error('Les comptes de démonstration sont interdits en production.');
  if ((await db.user.count()) > 0) {
    console.log('Base déjà remplie : aucune donnée ajoutée.');
    return;
  }

  const passwordHash = await hashPassword(PASSWORD);
  await db.user.create({
    data: { email: 'admin@formeo.local', name: 'Hery Rakotoarisoa', role: 'ADMIN', passwordHash },
  });
  const teacher = await db.user.create({
    data: {
      email: 'formateur@formeo.local',
      name: 'Njara Ramanantsoa',
      role: 'INSTRUCTOR',
      passwordHash,
    },
  });
  await db.user.create({
    data: { email: 'apprenant@formeo.local', name: 'Tahina Randrianasolo', passwordHash },
  });
  const { created } = await importCatalogue(db, teacher.id);

  console.log(
    `Données de départ créées : ${created} formations.\n` +
      `Comptes (mot de passe « ${PASSWORD} ») : admin@formeo.local, formateur@formeo.local, apprenant@formeo.local`,
  );
}

try {
  await main();
} finally {
  await db.$disconnect();
}
