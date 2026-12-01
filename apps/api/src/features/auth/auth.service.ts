import type { LoginInput, RegisterInput, User } from '@formeo/shared';
import bcrypt from 'bcryptjs';
import { db } from '../../db.js';
import { conflict, HttpError } from '../../lib/errors.js';
import { isUniqueViolation } from '../../lib/prisma-errors.js';
import { publicUserSelect, toUser } from '../../middleware/auth.js';

const ROUNDS = 12;
/** Comparé quand l'adresse est inconnue, pour que la durée ne révèle pas les comptes. */
const DUMMY_HASH = bcrypt.hashSync('mot-de-passe-factice', ROUNDS);

export const hashPassword = (password: string) => bcrypt.hash(password, ROUNDS);

/** L'inscription crée toujours un apprenant ; seul un administrateur change les rôles. */
export async function register(input: RegisterInput): Promise<User> {
  try {
    return toUser(
      await db.user.create({
        data: {
          name: input.name,
          email: input.email,
          passwordHash: await hashPassword(input.password),
        },
        select: publicUserSelect,
      }),
    );
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw conflict('Un compte existe déjà avec cette adresse e-mail.', 'email_taken');
    }
    throw error;
  }
}

export async function authenticate(
  input: LoginInput,
): Promise<{ user: User; sessionVersion: number }> {
  const record = await db.user.findUnique({ where: { email: input.email } });
  const valid = await bcrypt.compare(input.password, record?.passwordHash ?? DUMMY_HASH);
  if (!record || !valid) {
    throw new HttpError(401, 'invalid_credentials', 'Adresse e-mail ou mot de passe incorrect.');
  }
  const { id, email, name, headline, role, avatarKey, sessionVersion } = record;
  return { user: toUser({ id, email, name, headline, role, avatarKey }), sessionVersion };
}
