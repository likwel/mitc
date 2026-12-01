/** Ce que chacun modifie de son compte : informations, mot de passe, photo. */
import { randomBytes } from 'node:crypto';
import {
  MAX_AVATAR_BYTES,
  type PasswordChangeInput,
  type ProfileInput,
  type User,
} from '@formeo/shared';
import bcrypt from 'bcryptjs';
import { db } from '../../db.js';
import { conflict, HttpError, notFound } from '../../lib/errors.js';
import { isUniqueViolation } from '../../lib/prisma-errors.js';
import { publicUserSelect, toUser } from '../../middleware/auth.js';
import { hashPassword } from '../auth/auth.service.js';

const wrongPassword = (field: string) =>
  new HttpError(400, 'wrong_password', 'Mot de passe actuel incorrect.', {
    [field]: 'Mot de passe actuel incorrect.',
  });

export async function updateProfile(user: User, input: ProfileInput): Promise<User> {
  const changesEmail = input.email !== user.email;
  if (changesEmail) {
    // L'adresse sert à se connecter et à recevoir des invitations.
    const record = await db.user.findUniqueOrThrow({ where: { id: user.id } });
    if (!(await bcrypt.compare(input.currentPassword ?? '', record.passwordHash))) {
      throw wrongPassword('currentPassword');
    }
  }
  try {
    const saved = await db.user.update({
      where: { id: user.id },
      data: { name: input.name, headline: input.headline, email: input.email },
      select: publicUserSelect,
    });
    return toUser(saved);
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw conflict('Un compte existe déjà avec cette adresse e-mail.', 'email_taken');
    }
    throw error;
  }
}

/** Renvoie la nouvelle version de session : les autres connexions sont fermées. */
export async function changePassword(user: User, input: PasswordChangeInput): Promise<number> {
  const record = await db.user.findUniqueOrThrow({ where: { id: user.id } });
  if (!(await bcrypt.compare(input.currentPassword, record.passwordHash))) {
    throw wrongPassword('currentPassword');
  }
  const saved = await db.user.update({
    where: { id: user.id },
    data: {
      passwordHash: await hashPassword(input.newPassword),
      sessionVersion: { increment: 1 },
    },
    select: { sessionVersion: true },
  });
  return saved.sessionVersion;
}

/** Les premiers octets disent le format réel : le type annoncé ne suffit pas. */
const SIGNATURES: Record<string, (data: Buffer) => boolean> = {
  'image/jpeg': (data) => data.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])),
  'image/png': (data) => data.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex')),
  'image/webp': (data) =>
    data.toString('latin1', 0, 4) === 'RIFF' && data.toString('latin1', 8, 12) === 'WEBP',
};

export async function saveAvatar(userId: number, image: string): Promise<User> {
  const [header = '', encoded = ''] = image.split(',');
  const type = header.slice('data:'.length, header.indexOf(';'));
  const data = Buffer.from(encoded, 'base64');
  if (data.length > MAX_AVATAR_BYTES) {
    throw new HttpError(400, 'avatar_too_large', 'Photo trop lourde.');
  }
  if (!SIGNATURES[type]?.(data)) {
    throw new HttpError(400, 'invalid_image', 'Ce fichier n’est pas une image reconnue.');
  }
  const bytes = new Uint8Array(data);
  const saved = await db.user.update({
    where: { id: userId },
    data: {
      // Une nouvelle adresse à chaque photo : les navigateurs ne gardent pas l'ancienne.
      avatarKey: randomBytes(18).toString('base64url'),
      avatar: {
        upsert: { create: { type, data: bytes }, update: { type, data: bytes } },
      },
    },
    select: publicUserSelect,
  });
  return toUser(saved);
}

export async function removeAvatar(userId: number): Promise<User> {
  await db.userAvatar.deleteMany({ where: { userId } });
  const saved = await db.user.update({
    where: { id: userId },
    data: { avatarKey: null },
    select: publicUserSelect,
  });
  return toUser(saved);
}

export async function readAvatar(key: string) {
  const owner = await db.user.findUnique({
    where: { avatarKey: key },
    select: { avatar: true },
  });
  if (!owner?.avatar) throw notFound('Photo introuvable.');
  return owner.avatar;
}
