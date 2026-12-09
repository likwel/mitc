/**
 * Canal en direct de la salle de cours, en WebSocket. Il traverse les mandataires et les tunnels
 * qui retiennent les flux « Server-Sent Events », dont les tunnels rapides de Cloudflare.
 *
 * Le navigateur demande d'abord un ticket (requête protégée comme les autres), puis ouvre le
 * canal avec lui : un autre site ne peut ni l'obtenir ni s'en passer.
 */
import { randomBytes } from 'node:crypto';
import { STATUS_CODES, type IncomingMessage, type Server } from 'node:http';
import type { Duplex } from 'node:stream';
import { WebSocketServer, type WebSocket } from 'ws';
import { db } from '../../db.js';
import { HttpError } from '../../lib/errors.js';
import { publicUserSelect, toUser } from '../../middleware/auth.js';
import { findCall, ring } from './calls.service.js';
import * as rooms from './rooms.js';

export const SOCKET_PATH = '/api/calls/socket';
const TICKET_MS = 30_000;
/**
 * Un signe de vie régulier, dans les deux sens : le serveur repère un navigateur disparu, et le
 * navigateur un canal muet. Il garde aussi les mandataires ouverts.
 */
export const PING_MS = 10_000;

interface Claim {
  userId: number;
  enrollmentId: number;
  session?: string;
  expires: number;
}

/** En mémoire, comme les salles. */
const tickets = new Map<string, Claim>();

/** Un droit d'entrée à usage unique, valable quelques secondes. */
export function issueTicket(userId: number, enrollmentId: number, session?: string): string {
  const now = Date.now();
  for (const [key, claim] of tickets) if (claim.expires < now) tickets.delete(key);
  const ticket = randomBytes(24).toString('base64url');
  tickets.set(ticket, { userId, enrollmentId, session, expires: now + TICKET_MS });
  return ticket;
}

function spend(ticket: string): Claim | null {
  const claim = tickets.get(ticket);
  tickets.delete(ticket);
  return claim && claim.expires >= Date.now() ? claim : null;
}

function refuse(socket: Duplex, status: number) {
  // La ligne d'état n'admet que de l'ASCII : le libellé standard.
  socket.end(
    `HTTP/1.1 ${status} ${STATUS_CODES[status]}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`,
  );
}

/** Fait entrer le canal dans la salle et l'en retire à sa fermeture. */
function enter(socket: WebSocket, courseId: number, person: rooms.Person) {
  let alive = true;
  const heartbeat = setInterval(() => {
    if (!alive) return socket.terminate();
    alive = false;
    socket.ping();
    // Le navigateur ne voit pas les « ping » du protocole : il lui en faut un lisible.
    if (socket.readyState === socket.OPEN) socket.send(JSON.stringify({ event: 'ping', data: {} }));
  }, PING_MS);
  socket.on('pong', () => (alive = true));
  socket.on('error', () => socket.terminate());
  const leave = rooms.join(courseId, person, {
    send: (event, data = {}) => {
      if (socket.readyState === socket.OPEN) socket.send(JSON.stringify({ event, data }));
    },
    close: () => socket.close(4000),
  });
  socket.on('close', (code) => {
    clearInterval(heartbeat);
    // 1000 : départ voulu. Tout autre code : coupure, la personne peut revenir.
    leave(code === 1000);
  });
}

/** Branche les salles de cours sur le serveur HTTP ; renvoie de quoi tout fermer. */
export function attachCallSockets(server: Server): () => void {
  // Le canal ne sert qu'à recevoir : tout envoi passe par les routes de l'API.
  const sockets = new WebSocketServer({ noServer: true, maxPayload: 1024 });

  async function upgrade(request: IncomingMessage, socket: Duplex, head: Buffer) {
    socket.on('error', () => socket.destroy());
    const url = new URL(request.url ?? '/', 'http://formeo');
    if (url.pathname !== SOCKET_PATH) return refuse(socket, 404);
    const claim = spend(url.searchParams.get('ticket') ?? '');
    if (!claim) return refuse(socket, 401);
    try {
      // Les droits sont revérifiés : ils ont pu changer depuis le ticket.
      const record = await db.user.findUnique({
        where: { id: claim.userId },
        select: publicUserSelect,
      });
      if (!record) return refuse(socket, 401);
      const user = toUser(record);
      const { courseId, peerId, info } = await findCall(user, claim.enrollmentId);
      if (!rooms.isMember(courseId, peerId)) await ring(user.id, peerId, claim.enrollmentId);
      // La séance déjà ouverte de l'apprenant est marquée « en visio ».
      if (info.role === 'LEARNER') {
        await db.studySession.updateMany({
          where: { enrollmentId: claim.enrollmentId, endedAt: null },
          data: { inCall: true },
        });
      }
      sockets.handleUpgrade(request, socket, head, (channel) =>
        enter(channel, courseId, {
          userId: user.id,
          name: user.name,
          avatarUrl: user.avatarUrl,
          role: info.role,
          session: claim.session,
        }),
      );
    } catch (error) {
      if (!(error instanceof HttpError)) console.error(error);
      refuse(socket, error instanceof HttpError ? error.status : 500);
    }
  }

  server.on('upgrade', (request, socket, head) => void upgrade(request, socket, head));
  return () => sockets.clients.forEach((channel) => channel.terminate());
}
