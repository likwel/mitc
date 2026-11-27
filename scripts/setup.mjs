#!/usr/bin/env node
/**
 * Prépare tout ce qu'il faut avant « npm run dev » : fichier .env, base PostgreSQL,
 * paquet partagé, client Prisma, migrations et données de démonstration.
 * Chaque étape peut être rejouée sans risque.
 */
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createConnection } from 'node:net';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const envFile = `${root}.env`;
const seed = !process.argv.includes('--no-seed');

function run(label, command, args) {
  console.log(`\n▶ ${label}`);
  const result = spawnSync(command, args, {
    cwd: root,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  if (result.status !== 0) {
    console.error(`\n✖ Échec de l'étape « ${label} ».`);
    if (command === 'docker') {
      console.error(
        'Vérifier que Docker est démarré, ou renseigner dans .env la DATABASE_URL de votre PostgreSQL.',
      );
    }
    process.exit(1);
  }
}

if (!existsSync(envFile)) {
  const content = readFileSync(`${root}.env.example`, 'utf8').replace(
    /^JWT_SECRET=.*$/m,
    `JWT_SECRET=${randomBytes(48).toString('base64url')}`,
  );
  writeFileSync(envFile, content, { mode: 0o600 });
  console.log('Fichier .env créé avec un secret aléatoire.');
}

process.loadEnvFile(envFile);
const database = new URL(process.env.DATABASE_URL);

const busy = (port, host) =>
  new Promise((resolve) => {
    const socket = createConnection({ host, port });
    socket.setTimeout(1000, () => socket.destroy());
    socket.once('connect', () => (socket.destroy(), resolve(true)));
    socket.once('error', () => resolve(false));
    socket.once('close', () => resolve(false));
  });

// Avant « npm run dev » : une seconde instance échouerait et perturberait la première.
if (process.env.npm_lifecycle_event === 'predev') {
  for (const port of [Number(process.env.API_PORT ?? 4100), 5180]) {
    if ((await busy(port, '127.0.0.1')) || (await busy(port, '::1'))) {
      console.error(
        `\n✖ Le port ${port} est déjà utilisé : Formeo tourne sans doute dans un autre terminal.\n` +
          '  Ouvrir http://localhost:5180, ou arrêter l’autre instance (Ctrl+C) avant de relancer.',
      );
      process.exit(1);
    }
  }
}

// La base Docker n'est démarrée que si .env pointe dessus.
if (['localhost', '127.0.0.1'].includes(database.hostname) && database.port === '5435') {
  run('Base PostgreSQL (Docker)', 'docker', ['compose', 'up', '-d', '--wait', 'db']);
}

run('Paquet partagé', 'npm', ['run', 'build', '-w', '@formeo/shared']);
run('Client Prisma', 'npm', ['run', 'db:generate', '-w', '@formeo/api']);
run('Migrations', 'npm', ['run', 'db:deploy', '-w', '@formeo/api']);
if (seed) run('Données de démonstration', 'npm', ['run', 'db:seed', '-w', '@formeo/api']);
