import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config({ path: fileURLToPath(new URL('../../../.env', import.meta.url)), quiet: true });

const schema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  DATABASE_URL: z.string().min(1),
  JWT_SECRET: z.string().min(32, '32 caractères minimum'),
  API_PORT: z.coerce.number().int().positive().default(4100),
  /** « false » seulement pour servir la production en HTTP hors localhost. */
  COOKIE_SECURE: z.enum(['true', 'false']).optional(),
  /** Nombre de mandataires inverses devant l'API (adresse client réelle pour la limite de débit). */
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),
  /** Visioconférence : serveur STUN (vide pour n'en utiliser aucun) et relais TURN facultatif. */
  STUN_URL: z.string().default('stun:stun.l.google.com:19302'),
  TURN_URL: z.string().optional(),
  TURN_USERNAME: z.string().optional(),
  TURN_CREDENTIAL: z.string().optional(),
  /** Relais géré de Cloudflare (Realtime > TURN Server) : identifiant et secret de la clé. */
  CLOUDFLARE_TURN_KEY_ID: z.string().trim().optional(),
  CLOUDFLARE_TURN_KEY_API_TOKEN: z.string().trim().optional(),
  /** Serveur d'e-mail pour les invitations (« smtp://compte:motdepasse@serveur:587 »). */
  SMTP_URL: z.string().optional(),
  /** Plus simple que SMTP_URL : un mot de passe n'a pas à être encodé. */
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().int().positive().default(587),
  SMTP_USER: z.string().optional(),
  SMTP_PASSWORD: z.string().optional(),
  MAIL_FROM: z.string().default('Formeo <ne-pas-repondre@formeo.local>'),
  /** Adresse publique du site, écrite dans les e-mails. */
  APP_URL: z.url({ protocol: /^https?$/ }).optional(),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  // Ne jamais afficher les valeurs : elles contiennent les secrets.
  const problems = parsed.error.issues.map((i) => `${i.path.join('.')} : ${i.message}`);
  throw new Error(`Configuration invalide (voir .env.example) — ${problems.join(' ; ')}`);
}

const env = parsed.data;

// Un lien envoyé par e-mail ne se déduit jamais de la requête reçue.
if (env.NODE_ENV === 'production' && (env.SMTP_URL || env.SMTP_HOST) && !env.APP_URL) {
  throw new Error('Configuration invalide : APP_URL est nécessaire pour envoyer des e-mails.');
}
// La moitié d'une clé ne sert à rien : mieux vaut le dire au démarrage.
if (!env.CLOUDFLARE_TURN_KEY_ID !== !env.CLOUDFLARE_TURN_KEY_API_TOKEN) {
  throw new Error(
    'Configuration invalide : CLOUDFLARE_TURN_KEY_ID et CLOUDFLARE_TURN_KEY_API_TOKEN vont ensemble.',
  );
}
const localSite = `http://localhost:${env.NODE_ENV === 'production' ? env.API_PORT : 5180}`;

export const config = {
  env: env.NODE_ENV,
  isProduction: env.NODE_ENV === 'production',
  isTest: env.NODE_ENV === 'test',
  databaseUrl: env.DATABASE_URL,
  jwtSecret: env.JWT_SECRET,
  port: env.API_PORT,
  cookieSecure: env.COOKIE_SECURE ? env.COOKIE_SECURE === 'true' : env.NODE_ENV === 'production',
  trustProxy: env.TRUST_PROXY,
  smtp: env.SMTP_HOST
    ? {
        host: env.SMTP_HOST,
        port: env.SMTP_PORT,
        // 465 : chiffré d'emblée ; les autres ports passent au chiffrement après connexion.
        secure: env.SMTP_PORT === 465,
        auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASSWORD ?? '' } : undefined,
      }
    : env.SMTP_URL
      ? { url: env.SMTP_URL }
      : null,
  mailFrom: env.MAIL_FROM,
  appUrl: (env.APP_URL ?? localSite).replace(/\/+$/, ''),
  // Jamais pendant les tests : ils ne doivent pas appeler Cloudflare.
  cloudflareTurn:
    env.NODE_ENV !== 'test' && env.CLOUDFLARE_TURN_KEY_ID && env.CLOUDFLARE_TURN_KEY_API_TOKEN
      ? { keyId: env.CLOUDFLARE_TURN_KEY_ID, apiToken: env.CLOUDFLARE_TURN_KEY_API_TOKEN }
      : null,
  iceServers: [
    ...(env.STUN_URL ? [{ urls: env.STUN_URL }] : []),
    // Plusieurs adresses possibles, séparées par des virgules (UDP, TCP, TLS).
    ...(env.TURN_URL?.split(',') ?? []).flatMap((url) =>
      url.trim()
        ? [{ urls: url.trim(), username: env.TURN_USERNAME, credential: env.TURN_CREDENTIAL }]
        : [],
    ),
  ],
};
