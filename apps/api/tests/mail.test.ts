import { createServer, type Server } from 'node:net';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it, vi } from 'vitest';

/** Un serveur SMTP minimal : accepte les messages et les retient. */
async function smtpServer() {
  const received: string[] = [];
  const commands: string[] = [];
  const server: Server = createServer((socket) => {
    let data: string | null = null;
    let buffer = '';
    socket.write('220 essai\r\n');
    socket.on('data', (chunk) => {
      buffer += chunk.toString('utf8');
      let end: number;
      while ((end = buffer.indexOf('\r\n')) >= 0) {
        const line = buffer.slice(0, end);
        buffer = buffer.slice(end + 2);
        if (data !== null) {
          if (line === '.') {
            received.push(data);
            data = null;
            socket.write('250 reçu\r\n');
          } else data += `${line}\n`;
          continue;
        }
        commands.push(line);
        if (/^EHLO/i.test(line)) socket.write('250-essai\r\n250 AUTH PLAIN\r\n');
        else if (/^AUTH/i.test(line)) socket.write('235 ok\r\n');
        else if (/^DATA/i.test(line)) {
          data = '';
          socket.write('354 envoyez\r\n');
        } else if (/^QUIT/i.test(line)) socket.end('221 au revoir\r\n');
        else socket.write('250 ok\r\n');
      }
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  return { server, port: (server.address() as AddressInfo).port, received, commands };
}

const servers: Server[] = [];
afterEach(() => {
  servers.splice(0).forEach((server) => server.close());
  vi.unstubAllEnvs();
  vi.resetModules();
});

/** Le module d'envoi, chargé avec la configuration donnée. */
async function mailer(env: Record<string, string>) {
  vi.resetModules();
  for (const [name, value] of Object.entries(env)) vi.stubEnv(name, value);
  return import('../src/lib/mailer.js');
}

const mail = {
  to: 'invitee@test.local',
  subject: 'Dossier « Équipe »',
  text: 'Bonjour',
  html: '<p>Bonjour</p>',
};

describe('envoi des e-mails', () => {
  it('remet le message au serveur configuré par SMTP_HOST, avec identifiants', async () => {
    const smtp = await smtpServer();
    servers.push(smtp.server);
    const { sendMail } = await mailer({
      SMTP_HOST: '127.0.0.1',
      SMTP_PORT: String(smtp.port),
      SMTP_USER: 'compte',
      // Des caractères qu'une adresse « smtp:// » obligerait à encoder.
      SMTP_PASSWORD: 'p@ss:mot/#1',
      MAIL_FROM: 'Formeo <envoi@test.local>',
    });
    expect(await sendMail(mail)).toBe('SENT');
    expect(smtp.commands.join('\n')).toMatch(/AUTH PLAIN/);
    expect(smtp.commands).toContain('RCPT TO:<invitee@test.local>');
    expect(smtp.received[0]).toMatch(/Content-Type: multipart\/alternative/);
    expect(smtp.received[0]).toContain('<p>Bonjour</p>');
  });

  it('accepte aussi une adresse SMTP_URL', async () => {
    const smtp = await smtpServer();
    servers.push(smtp.server);
    const { sendMail } = await mailer({ SMTP_URL: `smtp://127.0.0.1:${smtp.port}` });
    expect(await sendMail(mail)).toBe('SENT');
    expect(smtp.received).toHaveLength(1);
  });

  it('distingue l’absence de serveur et l’échec', async () => {
    expect(await (await mailer({ SMTP_URL: '', SMTP_HOST: '' })).sendMail(mail)).toBe(
      'NOT_CONFIGURED',
    );
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { sendMail } = await mailer({ SMTP_HOST: '127.0.0.1', SMTP_PORT: '1' });
    expect(await sendMail(mail)).toBe('FAILED');
    expect(errors.mock.calls.flat().join(' ')).not.toContain('invitee@test.local');
    errors.mockRestore();
  });

  it('n’injecte rien dans le message depuis un texte saisi', async () => {
    const { buttonMail } = await mailer({});
    const html = buttonMail(['<img src=x onerror=alert(1)>'], {
      label: 'Ouvrir',
      url: 'https://exemple.mg/"><script>',
    });
    expect(html).not.toMatch(/<img|<script/);
  });
});
