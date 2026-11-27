#!/usr/bin/env node
/** Démarrage en production : l'API sert aussi le front compilé (après « npm run build »). */
process.env.NODE_ENV = 'production';
await import('../apps/api/dist/server.js');
