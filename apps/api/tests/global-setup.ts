import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import type { TestProject } from 'vitest/node';

/** Crée la base de test au besoin et y applique les migrations. */
export default async function setup(project: TestProject) {
  const url = new URL(String(project.config.env.DATABASE_URL));
  const name = url.pathname.slice(1);
  // Garde-fou : les tests vident les tables.
  if (!/^[a-z0-9_]+_test$/.test(name)) {
    throw new Error(`Base de test refusée : « ${name} » doit se terminer par _test.`);
  }

  const admin = new URL(url);
  admin.pathname = '/postgres';
  const client = new pg.Client({ connectionString: admin.toString() });
  await client.connect();
  const found = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [name]);
  if (found.rowCount === 0) await client.query(`CREATE DATABASE ${name}`);
  await client.end();

  execSync('npx prisma migrate deploy', {
    cwd: fileURLToPath(new URL('..', import.meta.url)),
    env: { ...process.env, DATABASE_URL: url.toString() },
    stdio: 'pipe',
  });
}
