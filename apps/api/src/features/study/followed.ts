import type { User } from '@formeo/shared';
import type { Prisma } from '../../generated/prisma/client.js';

/** Les inscriptions d'apprenants qu'un formateur (ou un administrateur) peut suivre. */
export const followedBy = (user: User) =>
  ({
    userId: { not: user.id },
    user: { role: 'STUDENT' },
    course: {
      deletedAt: null,
      instructorId: user.role === 'ADMIN' ? undefined : user.id,
    },
  }) satisfies Prisma.EnrollmentWhereInput;
