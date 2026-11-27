/**
 * Envoi d'e-mails par SMTP. Sans serveur configuré (`SMTP_URL`), rien n'est envoyé et
 * l'appelant l'apprend : l'interface propose alors de transmettre le lien soi-même.
 */
import nodemailer from 'nodemailer';
import { config } from '../config.js';

export interface Mail {
  to: string;
  subject: string;
  text: string;
}
export type MailTransport = (mail: Mail & { from: string }) => Promise<unknown>;

function smtp(url: string): MailTransport {
  const transport = nodemailer.createTransport({
    url,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  });
  return (mail) => transport.sendMail(mail);
}

let transport: MailTransport | null = config.smtpUrl ? smtp(config.smtpUrl) : null;

/** Pour les tests : remplace le serveur d'e-mail. */
export function setMailTransport(next: MailTransport | null) {
  transport = next;
}

/** Vrai si le message a été remis au serveur d'e-mail. */
export async function sendMail(mail: Mail): Promise<boolean> {
  if (!transport) return false;
  try {
    // L'objet tient sur une ligne, quel que soit le texte saisi.
    const subject = mail.subject.replace(/[\r\n]+/g, ' ');
    await transport({ ...mail, subject, from: config.mailFrom });
    return true;
  } catch (error) {
    // Ni destinataire ni contenu dans les journaux.
    console.error('Envoi d’e-mail impossible :', (error as Error).message);
    return false;
  }
}
