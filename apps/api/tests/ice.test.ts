import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createIceProvider,
  fetchTurnServers,
  TURN_TTL_SECONDS,
} from '../src/features/calls/ice.js';

const turn = { keyId: 'cle-123', apiToken: 'jeton-secret' };
const fallback = [{ urls: 'stun:stun.exemple.mg:3478' }];
/** La réponse documentée par Cloudflare. */
const documented = {
  iceServers: [
    { urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.cloudflare.com:53'] },
    {
      urls: [
        'turn:turn.cloudflare.com:3478?transport=udp',
        'turn:turn.cloudflare.com:3478?transport=tcp',
        'turns:turn.cloudflare.com:5349?transport=tcp',
        'turn:turn.cloudflare.com:53?transport=udp',
        'turn:turn.cloudflare.com:80?transport=tcp',
        'turns:turn.cloudflare.com:443?transport=tcp',
      ],
      username: 'u',
      credential: 'c',
    },
  ],
};
const ok = () => vi.fn(() => Promise.resolve(Response.json(documented, { status: 201 })));

beforeEach(() => vi.spyOn(console, 'error').mockImplementation(() => {}));
afterEach(() => vi.restoreAllMocks());

describe('relais TURN', () => {
  it('demande des identifiants temporaires et garde les adresses utiles', async () => {
    const send = ok();
    const servers = await fetchTurnServers(turn, send as unknown as typeof fetch);
    const [url, init] = send.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(
      'https://rtc.live.cloudflare.com/v1/turn/keys/cle-123/credentials/generate-ice-servers',
    );
    expect(init.method).toBe('POST');
    expect(init.headers).toMatchObject({ Authorization: 'Bearer jeton-secret' });
    expect(JSON.parse(init.body as string)).toEqual({ ttl: TURN_TTL_SECONDS });
    expect(servers).toEqual([
      { urls: ['stun:stun.cloudflare.com:3478'] },
      {
        urls: [
          'turn:turn.cloudflare.com:3478?transport=udp',
          'turn:turn.cloudflare.com:3478?transport=tcp',
          'turns:turn.cloudflare.com:443?transport=tcp',
        ],
        username: 'u',
        credential: 'c',
      },
    ]);
  });

  it('sans clé, donne les serveurs de la configuration sans appeler personne', async () => {
    const send = ok();
    const servers = createIceProvider({
      turn: null,
      fallback,
      send: send as unknown as typeof fetch,
    });
    expect(await servers()).toEqual(fallback);
    expect(send).not.toHaveBeenCalled();
  });

  it('réutilise les identifiants, puis les renouvelle à mi-parcours', async () => {
    const send = ok();
    let time = 0;
    const own = { urls: 'turn:chez-moi.mg:3478', username: 'a', credential: 'b' };
    const servers = createIceProvider({
      turn,
      fallback: [...fallback, own],
      send: send as unknown as typeof fetch,
      now: () => time,
    });
    const [first, second] = await Promise.all([servers(), servers()]);
    expect(first).toEqual(second);
    // Un relais saisi à la main reste proposé.
    expect(first).toContainEqual(own);
    expect(send).toHaveBeenCalledTimes(1);
    time = (TURN_TTL_SECONDS * 1000) / 2 - 1;
    await servers();
    expect(send).toHaveBeenCalledTimes(1);
    time += 1;
    await servers();
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('en panne, retombe sur la configuration et n’insiste qu’une minute après', async () => {
    const send = vi.fn(() => Promise.resolve(new Response('non', { status: 401 })));
    let time = 0;
    const servers = createIceProvider({
      turn,
      fallback,
      send: send as unknown as typeof fetch,
      now: () => time,
    });
    expect(await servers()).toEqual(fallback);
    expect(await servers()).toEqual(fallback);
    expect(send).toHaveBeenCalledTimes(1);
    time = 60_000;
    await servers();
    expect(send).toHaveBeenCalledTimes(2);
    // Le journal ne contient jamais le jeton.
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain('jeton-secret');
  });

  it('garde les derniers identifiants encore valables pendant une panne', async () => {
    let fails = false;
    const send = vi.fn(() =>
      Promise.resolve(
        fails ? new Response('', { status: 500 }) : Response.json(documented, { status: 201 }),
      ),
    );
    let time = 0;
    const servers = createIceProvider({
      turn,
      fallback,
      send: send as unknown as typeof fetch,
      now: () => time,
    });
    const first = await servers();
    fails = true;
    time = TURN_TTL_SECONDS * 1000 - 1;
    expect(await servers()).toEqual(first);
    time += 70_000;
    expect(await servers()).toEqual(fallback);
  });
});
