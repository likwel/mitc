import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { defineConfig } from 'prisma/config';

dotenv.config({ path: fileURLToPath(new URL('../../.env', import.meta.url)), quiet: true });

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: {
    // Valeur par défaut = base du docker-compose, pour que `prisma generate` marche sans .env.
    url: process.env.DATABASE_URL ?? 'postgresql://formeo:formeo@localhost:5435/formeo',
  },
});
