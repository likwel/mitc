/**
 * Invitations par e-mail. Le lien contient un jeton tiré au hasard, dont seule l'empreinte
 * est conservée ; il ne vaut que pour un compte à l'adresse invitée.
 */
import { createHash, randomBytes } from 'node:crypto';
import {
  INVITATION_DAYS,
  MAX_FOLDER_INVITATIONS,
  type CreatedInvitation,
  type InvitationPreview,
  type User,
} from '@formeo/shared';
import { config } from '../../config.js';
import { db } from '../../db.js';
import { conflict, forbidden, HttpError, notFound } from '../../lib/errors.js';
import { buttonMail, sendMail } from '../../lib/mailer.js';
import { getFolder, invitationStatus, ownFolder } from './folders.service.js';

const fingerprint = (token: string) => createHash('sha256').update(token).digest('hex');

export async function invite(
  user: User,
  folderId: number,
  email: string,
): Promise<CreatedInvitation> {
  const folder = await ownFolder(user.id, folderId);
  if (email === user.email.toLowerCase()) {
    throw new HttpError(400, 'own_email', 'C’est votre propre adresse.', {
      email: 'Invitez une autre personne.',
    });
  }
  const existing = await db.folderInvitation.findUnique({
    where: { folderId_email: { folderId, email } },
  });
  if (existing?.acceptedAt) {
    throw conflict('Cette personne a déjà accès au dossier.', 'already_member');
  }
  if (
    !existing &&
    (await db.folderInvitation.count({ where: { folderId } })) >= MAX_FOLDER_INVITATIONS
  ) {
    throw conflict(`${MAX_FOLDER_INVITATIONS} invitations au maximum.`, 'too_many_invitations');
  }

  // Inviter à nouveau remplace le lien : l'ancien ne fonctionne plus.
  const token = randomBytes(32).toString('base64url');
  const data = {
    tokenHash: fingerprint(token),
    expiresAt: new Date(Date.now() + INVITATION_DAYS * 86_400_000),
  };
  await db.folderInvitation.upsert({
    where: { folderId_email: { folderId, email } },
    create: { folderId, email, ...data },
    update: data,
  });

  const link = `/invitations/${token}`;
  const url = `${config.appUrl}${link}`;
  const intro = [
    'Bonjour,',
    `${user.name} (${user.email}) vous invite à consulter le dossier de formations « ${folder.name} » et à suivre ses formations.`,
    `Pas encore inscrit ? Créez votre compte avec l’adresse ${email} pour ouvrir le dossier. Sinon, connectez-vous avec elle.`,
  ];
  const outro = `Le lien est valable ${INVITATION_DAYS} jours. Si vous n’attendiez pas ce message, ignorez-le.`;
  const emailStatus = await sendMail({
    to: email,
    subject: `${user.name} partage avec vous le dossier « ${folder.name} » sur Formeo`,
    text: [...intro, `Ouvrir l’invitation : ${url}`, outro].join('\n\n'),
    html: buttonMail([...intro, outro], { label: 'Ouvrir l’invitation', url }),
  });
  const { hostname } = new URL(config.appUrl);
  const localLink = ['localhost', '127.0.0.1', '[::1]'].includes(hostname);
  return { folder: await getFolder(user.id, folderId), link, emailStatus, localLink };
}

export async function revokeInvitation(userId: number, folderId: number, id: number) {
  await ownFolder(userId, folderId);
  const { count } = await db.folderInvitation.deleteMany({ where: { id, folderId } });
  if (!count) throw notFound('Invitation introuvable.');
  return getFolder(userId, folderId);
}

async function findByToken(token: string) {
  const invitation = await db.folderInvitation.findUnique({
    where: { tokenHash: fingerprint(token) },
    include: { folder: { include: { owner: { select: { name: true } } } } },
  });
  if (!invitation) throw notFound('Cette invitation n’existe pas ou a été annulée.');
  return invitation;
}

export async function previewInvitation(
  token: string,
  user: User | null,
): Promise<InvitationPreview> {
  const invitation = await findByToken(token);
  return {
    folderName: invitation.folder.name,
    ownerName: invitation.folder.owner.name,
    email: invitation.email,
    status: invitationStatus(invitation),
    folderId: user && invitation.userId === user.id ? invitation.folderId : null,
  };
}

export async function acceptInvitation(token: string, user: User): Promise<{ folderId: number }> {
  const invitation = await findByToken(token);
  const { folderId } = invitation;
  if (invitation.userId === user.id) return { folderId };
  if (invitation.email !== user.email.toLowerCase()) {
    throw forbidden(`Cette invitation est destinée à l’adresse ${invitation.email}.`);
  }
  const status = invitationStatus(invitation);
  if (status === 'EXPIRED') {
    throw new HttpError(410, 'invitation_expired', 'Cette invitation a expiré.');
  }
  // La condition évite qu'un lien serve deux fois.
  const { count } = await db.folderInvitation.updateMany({
    where: { id: invitation.id, acceptedAt: null },
    data: { acceptedAt: new Date(), userId: user.id },
  });
  if (!count) throw conflict('Cette invitation a déjà été utilisée.', 'invitation_used');
  return { folderId };
}
