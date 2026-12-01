import { createApp } from './app.js';
import { config } from './config.js';
import { db } from './db.js';
import { attachCallSockets } from './features/calls/socket.js';

// L'écoute ne commence qu'une fois la base joignable.
await db.$queryRaw`SELECT 1`;

// En développement, seule la machine locale (donc le proxy Vite) peut joindre l'API.
const host = config.isProduction ? '0.0.0.0' : '127.0.0.1';

const server = createApp().listen(config.port, host, (error) => {
  if (error) {
    console.error(`Impossible d'écouter sur le port ${config.port} : ${error.message}`);
    process.exit(1);
  }
  console.log(`API Formeo prête sur http://localhost:${config.port}/api`);
});

const closeCalls = attachCallSockets(server);

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    server.close(() => void db.$disconnect().then(() => process.exit(0)));
    closeCalls();
    server.closeAllConnections();
  });
}
