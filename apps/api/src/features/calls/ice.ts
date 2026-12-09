/**
 * Serveurs qui aident deux navigateurs à se joindre. Un serveur STUN suffit quand la liaison
 * directe est possible ; derrière certains réseaux (4G, entreprise), il faut un relais TURN.
 *
 * Avec une clé « TURN » de Cloudflare Realtime, l'API demande des identifiants temporaires et les
 * réutilise. La clé ne quitte jamais le serveur ; le navigateur ne reçoit que ces identifiants.
 */
import type { IceServer } from '@formeo/shared';
import { z } from 'zod';
import { config } from '../../config.js';

/** Durée de validité demandée ; renouvelés à mi-parcours, il en reste toujours 12 h. */
export const TURN_TTL_SECONDS = 24 * 3600;
/** Après un échec, l'API n'insiste pas à chaque entrée en salle. */
const RETRY_AFTER_MS = 60_000;

export interface TurnKey {
  keyId: string;
  apiToken: string;
}

const answer = z.object({
  iceServers: z.array(
    z.object({
      urls: z.union([z.string(), z.array(z.string())]),
      username: z.string().optional(),
      credential: z.string().optional(),
    }),
  ),
});

/**
 * Quelques adresses suffisent (au-delà, le navigateur ralentit) : UDP d'abord, puis TCP, puis
 * TLS sur le port 443 pour les pare-feux stricts.
 */
const USEFUL = [
  /^stun:[^?]+:3478$/,
  /^turn:[^?]+:3478\?transport=udp$/,
  /^turn:[^?]+:3478\?transport=tcp$/,
  /^turns:[^?]+:443\?transport=tcp$/,
];

function trim(servers: IceServer[]): IceServer[] {
  const kept = servers.flatMap((server) => {
    const urls = [server.urls].flat().filter((url) => USEFUL.some((useful) => useful.test(url)));
    return urls.length ? [{ ...server, urls }] : [];
  });
  // Adresses d'une forme inconnue : mieux vaut les transmettre toutes que n'en donner aucune.
  return kept.length ? kept : servers;
}

export async function fetchTurnServers(
  { keyId, apiToken }: TurnKey,
  send: typeof fetch = fetch,
): Promise<IceServer[]> {
  const response = await send(
    `https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(keyId)}/credentials/generate-ice-servers`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ ttl: TURN_TTL_SECONDS }),
      signal: AbortSignal.timeout(5000),
    },
  );
  if (!response.ok) throw new Error(`Cloudflare TURN a répondu ${response.status}.`);
  return trim(answer.parse(await response.json()).iceServers);
}

/** La liste à donner aux navigateurs ; sans clé, ou en cas de panne, celle de la configuration. */
export function createIceProvider({
  turn,
  fallback,
  send,
  now = Date.now,
}: {
  turn: TurnKey | null;
  fallback: IceServer[];
  send?: typeof fetch;
  now?: () => number;
}) {
  let cached: { servers: IceServer[]; renewAt: number; expiresAt: number } | null = null;
  let retryAt = 0;
  let asking: Promise<void> | null = null;
  // Les relais saisis à la main (TURN_URL) restent proposés ; le STUN de Cloudflare suffit.
  const own = fallback.filter((server) => server.username);

  const renew = async () => {
    try {
      const servers = await fetchTurnServers(turn!, send);
      const at = now();
      cached = {
        servers: [...servers, ...own],
        renewAt: at + (TURN_TTL_SECONDS * 1000) / 2,
        expiresAt: at + TURN_TTL_SECONDS * 1000,
      };
    } catch (error) {
      retryAt = now() + RETRY_AFTER_MS;
      // Le message ne contient ni la clé ni le jeton.
      console.error('Relais TURN indisponible :', (error as Error).message);
    }
  };

  return async (): Promise<IceServer[]> => {
    if (!turn) return fallback;
    const at = now();
    if ((!cached || at >= cached.renewAt) && at >= retryAt) {
      // Plusieurs entrées en même temps : une seule demande.
      asking ??= renew().finally(() => (asking = null));
      await asking;
    }
    return cached && now() < cached.expiresAt ? cached.servers : fallback;
  };
}

export const iceServers = createIceProvider({
  turn: config.cloudflareTurn,
  fallback: config.iceServers,
});
