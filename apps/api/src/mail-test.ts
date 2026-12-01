/** Vérifie la configuration e-mail : « npm run mail:test -- votre@adresse ». */
import { config } from './config.js';
import { createSmtp } from './lib/mailer.js';

const to = process.argv[2];
if (!to?.includes('@')) {
  console.error('Usage : npm run mail:test -- destinataire@exemple.mg');
  process.exit(1);
}
if (!config.smtp) {
  console.error(
    'Aucun serveur d’e-mail : renseignez SMTP_HOST (ou SMTP_URL) dans .env, voir .env.example.',
  );
  process.exit(1);
}
try {
  const transport = createSmtp(config.smtp);
  await transport.verify();
  console.log('Connexion au serveur et identifiants : OK.');
  await transport.sendMail({
    from: config.mailFrom,
    to,
    subject: 'Essai Formeo',
    text: `Cet e-mail confirme que Formeo peut envoyer des invitations.\n\nAdresse du site utilisée dans les liens : ${config.appUrl}`,
  });
  console.log(`E-mail remis au serveur pour ${to}. Vérifiez aussi les indésirables.`);
  console.log(`Les liens des invitations pointeront vers : ${config.appUrl}`);
} catch (error) {
  console.error('Échec :', (error as Error).message);
  process.exit(1);
}
