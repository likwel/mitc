/**
 * Envoi d'e-mails par SMTP. Sans serveur configuré, rien n'est envoyé et l'appelant
 * l'apprend : l'interface propose alors de transmettre le lien soi-même.
 */
import type { MailStatus } from '@formeo/shared';
import nodemailer from 'nodemailer';
import { config } from '../config.js';

export interface Mail {
  to: string;
  subject: string;
  text: string;
  html?: string;
}
export type MailTransport = (mail: Mail & { from: string }) => Promise<unknown>;

export function createSmtp(smtp: NonNullable<typeof config.smtp>) {
  return nodemailer.createTransport({
    ...smtp,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  });
}

function defaultTransport(): MailTransport | null {
  if (!config.smtp) return null;
  const transport = createSmtp(config.smtp);
  return (mail) => transport.sendMail(mail);
}

let transport = defaultTransport();

/** Pour les tests : remplace le serveur d'e-mail. */
export function setMailTransport(next: MailTransport | null) {
  transport = next;
}

/** « SENT » : le message a été remis au serveur d'e-mail. */
export async function sendMail(mail: Mail): Promise<MailStatus> {
  if (!transport) return 'NOT_CONFIGURED';
  try {
    // L'objet tient sur une ligne, quel que soit le texte saisi.
    const subject = mail.subject.replace(/[\r\n]+/g, ' ');
    await transport({ ...mail, subject, from: config.mailFrom });
    return 'SENT';
  } catch (error) {
    // Ni destinataire ni contenu dans les journaux.
    console.error('Envoi d’e-mail impossible :', (error as Error).message);
    return 'FAILED';
  }
}

const escapes: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};
export const escapeHtml = (text: string) => text.replace(/[&<>"']/g, (c) => escapes[c]!);

/** Message simple avec un bouton, lisible aussi par les messageries sans images. */
export const buttonMail = (paragraphs: string[], button: { label: string; url: string }) =>
  `<!doctype html><html lang="fr"><body style="margin:0;padding:24px;background:#f5f4fb;font-family:Arial,Helvetica,sans-serif;color:#1c1b33">
<div style="max-width:520px;margin:0 auto;background:#fff;border-radius:16px;padding:28px">
<p style="margin:0 0 16px;font-size:22px;font-weight:bold;color:#653a93">Formeo</p>
${paragraphs.map((p) => `<p style="line-height:1.5">${escapeHtml(p)}</p>`).join('\n')}
<p style="margin:24px 0"><a href="${escapeHtml(button.url)}" style="display:inline-block;background:#454e9d;color:#fff;text-decoration:none;font-weight:bold;padding:12px 22px;border-radius:10px">${escapeHtml(button.label)}</a></p>
<p style="font-size:13px;color:#6b6a85;word-break:break-all">Si le bouton ne s’ouvre pas, copiez cette adresse : ${escapeHtml(button.url)}</p>
</div></body></html>`;
