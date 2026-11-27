import {
  MAX_FOLDER_COURSES,
  MAX_FOLDERS,
  type FolderDetail,
  type FolderInvitationItem,
  type FolderList,
  type FolderSummary,
  type InvitationStatus,
  type User,
} from '@formeo/shared';
import { db } from '../../db.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { conflict, notFound } from '../../lib/errors.js';
import { isUniqueViolation } from '../../lib/prisma-errors.js';
import { courseCardInclude, toCourseCard } from '../catalog/course-card.js';
import { listed } from '../catalog/visibility.js';

const folderInclude = {
  owner: { select: { name: true } },
  courses: {
    orderBy: [{ addedAt: 'asc' }, { courseId: 'asc' }],
    include: { course: { include: courseCardInclude } },
  },
  invitations: {
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    include: { user: { select: { name: true } } },
  },
} satisfies Prisma.FolderInclude;

type Folder = Prisma.FolderGetPayload<{ include: typeof folderInclude }>;

/** Ses propres dossiers, ou ceux dont on a accepté l'invitation. */
const accessible = (userId: number): Prisma.FolderWhereInput => ({
  OR: [{ ownerId: userId }, { invitations: { some: { userId, acceptedAt: { not: null } } } }],
});

export const invitationStatus = (invitation: {
  acceptedAt: Date | null;
  expiresAt: Date;
}): InvitationStatus =>
  invitation.acceptedAt ? 'ACCEPTED' : invitation.expiresAt < new Date() ? 'EXPIRED' : 'PENDING';

/** Une formation retirée, suspendue ou supprimée n'est plus montrée. */
const isListed = ({ course }: Folder['courses'][number]) =>
  course.published === listed.published && !course.suspendedAt && !course.deletedAt;

function toSummary(folder: Folder, userId: number): FolderSummary {
  const owned = folder.ownerId === userId;
  const visible = folder.courses.filter(isListed);
  return {
    id: folder.id,
    name: folder.name,
    ownerName: folder.owner.name,
    owned,
    courseCount: visible.length,
    memberCount: owned ? folder.invitations.filter((i) => i.acceptedAt).length : 0,
    // Le propriétaire retrouve aussi ce qu'il a rangé et qui n'est plus disponible.
    courseIds: (owned ? folder.courses : visible).map((entry) => entry.courseId),
    covers: visible
      .slice(0, 3)
      .map(({ course }) => ({ category: course.category.slug, level: course.level })),
    updatedAt: folder.updatedAt.toISOString(),
  };
}

const toInvitation = (invitation: Folder['invitations'][number]): FolderInvitationItem => ({
  id: invitation.id,
  email: invitation.email,
  status: invitationStatus(invitation),
  memberName: invitation.user?.name ?? null,
  expiresAt: invitation.expiresAt.toISOString(),
});

export async function listFolders(userId: number): Promise<FolderList> {
  const folders = await db.folder.findMany({
    where: accessible(userId),
    include: folderInclude,
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
  });
  const summaries = folders.map((folder) => toSummary(folder, userId));
  return {
    owned: summaries.filter((folder) => folder.owned),
    shared: summaries.filter((folder) => !folder.owned),
  };
}

/** Un dossier et les seules formations qu'il contient. */
export async function getFolder(userId: number, id: number): Promise<FolderDetail> {
  const folder = await db.folder.findFirst({
    where: { id, ...accessible(userId) },
    include: folderInclude,
  });
  // 404 : l'existence du dossier d'autrui n'est pas révélée.
  if (!folder) throw notFound('Dossier introuvable.');
  const visible = folder.courses.filter(isListed);
  const owned = folder.ownerId === userId;
  return {
    ...toSummary(folder, userId),
    courses: visible.map(({ course }) => toCourseCard(course)),
    unavailableCount: folder.courses.length - visible.length,
    invitations: owned ? folder.invitations.map(toInvitation) : [],
  };
}

/** Seul le propriétaire modifie un dossier. */
export async function ownFolder(userId: number, id: number) {
  const folder = await db.folder.findFirst({ where: { id, ownerId: userId } });
  if (!folder) throw notFound('Dossier introuvable.');
  return folder;
}

const sameName = () => conflict('Vous avez déjà un dossier de ce nom.', 'folder_exists');

export async function createFolder(user: User, name: string): Promise<FolderDetail> {
  if ((await db.folder.count({ where: { ownerId: user.id } })) >= MAX_FOLDERS) {
    throw conflict(`${MAX_FOLDERS} dossiers au maximum.`, 'too_many_folders');
  }
  try {
    const folder = await db.folder.create({ data: { name, ownerId: user.id } });
    return getFolder(user.id, folder.id);
  } catch (error) {
    throw isUniqueViolation(error) ? sameName() : error;
  }
}

export async function renameFolder(userId: number, id: number, name: string) {
  await ownFolder(userId, id);
  try {
    await db.folder.update({ where: { id }, data: { name } });
  } catch (error) {
    throw isUniqueViolation(error) ? sameName() : error;
  }
  return getFolder(userId, id);
}

export async function deleteFolder(userId: number, id: number): Promise<void> {
  await ownFolder(userId, id);
  await db.folder.delete({ where: { id } });
}

const touch = (id: number) => db.folder.update({ where: { id }, data: { updatedAt: new Date() } });

export async function addCourse(userId: number, id: number, courseId: number) {
  await ownFolder(userId, id);
  const course = await db.course.findFirst({
    where: { id: courseId, ...listed },
    select: { id: true },
  });
  if (!course) throw notFound('Formation introuvable.');
  if ((await db.folderCourse.count({ where: { folderId: id } })) >= MAX_FOLDER_COURSES) {
    throw conflict(`${MAX_FOLDER_COURSES} formations au maximum par dossier.`, 'folder_full');
  }
  await db.folderCourse.upsert({
    where: { folderId_courseId: { folderId: id, courseId } },
    create: { folderId: id, courseId },
    update: {},
  });
  await touch(id);
  return getFolder(userId, id);
}

export async function removeCourse(userId: number, id: number, courseId: number) {
  await ownFolder(userId, id);
  await db.folderCourse.deleteMany({ where: { folderId: id, courseId } });
  await touch(id);
  return getFolder(userId, id);
}

/** Une personne invitée se retire d'un dossier reçu. */
export async function leaveFolder(userId: number, id: number): Promise<void> {
  const { count } = await db.folderInvitation.deleteMany({ where: { folderId: id, userId } });
  if (!count) throw notFound('Dossier introuvable.');
}
