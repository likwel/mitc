import { defineConfig } from 'vitest/config';

/** Les tests tournent sur une base dédiée, vidée entre chaque test. */
const DATABASE_URL =
  process.env.TEST_DATABASE_URL ?? 'postgresql://formeo:formeo@localhost:5435/formeo_test';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    globalSetup: ['./tests/global-setup.ts'],
    fileParallelism: false,
    // Importer tout le catalogue deux fois peut dépasser le délai par défaut.
    testTimeout: 20_000,
    env: {
      NODE_ENV: 'test',
      DATABASE_URL,
      JWT_SECRET: 'secret-de-test-uniquement-0123456789abcdef',
      // Les réglages du poste (.env) ne doivent pas changer le résultat des tests.
      APP_URL: 'http://localhost:5180',
      TRUST_PROXY: '0',
      // Aucun test n'envoie d'e-mail réel, quel que soit le fichier .env.
      SMTP_URL: '',
      SMTP_HOST: '',
    },
  },
});
