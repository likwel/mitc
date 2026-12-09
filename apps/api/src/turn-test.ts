/** Vérifie la clé du relais TURN de Cloudflare : « npm run turn:test ». */
import { config } from './config.js';
import { fetchTurnServers } from './features/calls/ice.js';

if (!config.cloudflareTurn) {
  console.error(
    'Aucune clé : renseignez CLOUDFLARE_TURN_KEY_ID et CLOUDFLARE_TURN_KEY_API_TOKEN dans .env ' +
      '(voir README, « Relais TURN »).',
  );
  process.exit(1);
}
try {
  const urls = (await fetchTurnServers(config.cloudflareTurn)).flatMap((s) => [s.urls].flat());
  console.log('Clé acceptée. Adresses données aux navigateurs :');
  // Les identifiants temporaires ne sont pas affichés.
  for (const url of urls) console.log(`  ${url}`);
  if (!urls.some((url) => url.startsWith('turn'))) {
    console.error('Aucune adresse de relais dans la réponse.');
    process.exit(1);
  }
} catch (error) {
  console.error('Échec :', (error as Error).message);
  process.exit(1);
}
