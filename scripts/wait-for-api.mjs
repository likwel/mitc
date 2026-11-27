#!/usr/bin/env node
/** Attend que l'API écoute avant de démarrer Vite, pour éviter les erreurs de proxy. */
import { existsSync } from 'node:fs';
import { createConnection } from 'node:net';
import { fileURLToPath } from 'node:url';

const envFile = fileURLToPath(new URL('../.env', import.meta.url));
if (existsSync(envFile)) process.loadEnvFile(envFile);

const port = Number(process.env.API_PORT ?? 4100);
const deadline = Date.now() + 90_000;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function listening() {
  return new Promise((resolve) => {
    const socket = createConnection({ host: '127.0.0.1', port });
    const settle = (ok) => {
      socket.destroy();
      resolve(ok);
    };
    socket.setTimeout(1000);
    socket.once('connect', () => settle(true));
    socket.once('timeout', () => settle(false));
    socket.once('error', () => settle(false));
  });
}

let ready = false;
while (!ready && Date.now() < deadline) {
  ready = await listening();
  if (!ready) await sleep(500);
}

if (!ready) {
  console.error(`L'API n'a pas répondu sur le port ${port} : voir les lignes [api] ci-dessus.`);
  process.exitCode = 1;
}
