/**
 * Le profil qu'on visite. Un formateur qui propose des formations est visible de tous ; les
 * autres ne le sont que des personnes qui les côtoient : leur formateur, un administrateur, ou
 * les participants de la même séance en direct. L'adresse e-mail n'est jamais donnée.
 */
import type { ProfileCourse, PublicProfile, User } from '@formeo/shared';
import { db } from '../../db.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { avatarUrl } from '../../lib/avatar.js';
import { notFound } from '../../lib/errors.js';
import { met } from '../calls/rooms.js';
import { courseCardInclude, toCourseCard, type CourseWithOutline } from '../catalog/course-card.js';
import { listed } from '../catalog/visibility.js';

/** Un profil montre un aperçu, pas tout le catalogue. */
const SHOWN = 24;

function preview(
  course: CourseWithOutline,
  relation: ProfileCourse['relation'],
  percent: number | null,
): ProfileCourse {
  const { slug, title, level, category, lessonCount, durationMinutes } = toCourseCard(course);
  return { slug, title, level, category, lessonCount, durationMinutes, relation, percent };
}

export async function publicProfile(viewer: User | null, userId: number): Promise<PublicProfile> {
  const target = await db.user.findUnique({
    where: { id: userId },
    select: { id: true, name: true, headline: true, role: true, avatarKey: true, createdAt: true },
  });
  const missing = () => notFound('Profil introuvable.');
  if (!target) throw missing();
  const self = viewer?.id === target.id;
  const all = self || viewer?.role === 'ADMIN';
  const together = viewer ? met(viewer.id, target.id) : [];

  const taught =
    target.role === 'STUDENT'
      ? []
      : await db.course.findMany({
          where: {
            instructorId: target.id,
            deletedAt: null,
            // Hors du catalogue, une formation ne se montre qu'à qui la suit déjà.
            ...(!all && {
              OR: [listed, ...(viewer ? [{ enrollments: { some: { userId: viewer.id } } }] : [])],
            }),
          },
          include: courseCardInclude,
          orderBy: [{ title: 'asc' }, { id: 'asc' }],
          take: SHOWN,
        });

  // Les formations qu'elle suit : toutes pour elle et les administrateurs ; sinon celles que la
  // personne qui regarde enseigne, ou partage avec elle en ce moment.
  const shared: Prisma.EnrollmentWhereInput[] = viewer
    ? [{ course: { instructorId: viewer.id } }, { courseId: { in: together } }]
    : [];
  const followed =
    target.role === 'STUDENT' && viewer
      ? await db.enrollment.findMany({
          where: { userId: target.id, course: { deletedAt: null }, ...(!all && { OR: shared }) },
          include: {
            course: { include: courseCardInclude },
            progress: { select: { lessonId: true } },
          },
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          take: SHOWN,
        })
      : [];

  if (!all && !together.length && !taught.length && !followed.length) throw missing();

  return {
    id: target.id,
    name: target.name,
    headline: target.headline,
    role: target.role,
    avatarUrl: avatarUrl(target.avatarKey),
    memberSince: target.createdAt.toISOString(),
    courses: [
      ...taught.map((course) => preview(course, 'teaches', null)),
      ...followed.map(({ course, progress }) => {
        // L'avancement regarde l'apprenant et son formateur.
        const knows = all || course.instructorId === viewer!.id;
        const done = new Set(progress.map((p) => p.lessonId));
        const lessons = course.modules.flatMap((module) => module.lessons);
        const completed = lessons.filter((lesson) => done.has(lesson.id)).length;
        const percent = lessons.length ? Math.floor((completed / lessons.length) * 100) : 0;
        return preview(course, 'follows', knows ? percent : null);
      }),
    ],
  };
}
