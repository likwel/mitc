import {
  MAX_SESSION_SECONDS,
  MIN_SESSION_SECONDS,
  type ManualEntryInput,
  type PaymentInput,
  type Statement,
  type StatementCreateInput,
  type StatementLine,
  type StatementStatus,
  type TimeEntry,
  type Timesheet,
  type TimerStartInput,
  type User,
} from '@formeo/shared';
import { db, type Tx } from '../../db.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { conflict, forbidden, HttpError, notFound } from '../../lib/errors.js';

const entryInclude = { course: { select: { title: true } } } as const;
type EntryRecord = Prisma.TimeEntryGetPayload<{ include: typeof entryInclude }>;

export const secondsBetween = (start: Date, end: Date) =>
  Math.max(0, Math.floor((end.getTime() - start.getTime()) / 1000));

/** Montant d'une session, arrondi à l'ariary. */
export const amountFor = (seconds: number, rateAr: number) => Math.round((seconds * rateAr) / 3600);

function toEntry(entry: EntryRecord, now = new Date()): TimeEntry {
  const seconds = Math.min(
    secondsBetween(entry.startedAt, entry.endedAt ?? now),
    MAX_SESSION_SECONDS,
  );
  return {
    id: entry.id,
    courseTitle: entry.course?.title ?? null,
    note: entry.note,
    startedAt: entry.startedAt.toISOString(),
    endedAt: entry.endedAt?.toISOString() ?? null,
    seconds,
    rateAr: entry.rateAr,
    amountAr: amountFor(seconds, entry.rateAr),
    source: entry.source,
  };
}

/** Un cours publié (n'importe quel formateur peut l'animer) ou l'un des siens. */
const selectableCourses = (userId: number): Prisma.CourseWhereInput => ({
  deletedAt: null,
  OR: [{ published: true }, { instructorId: userId }],
});

export async function timesheet(userId: number): Promise<Timesheet> {
  const [user, entries, courses] = await Promise.all([
    db.user.findUniqueOrThrow({ where: { id: userId }, select: { hourlyRateAr: true } }),
    db.timeEntry.findMany({
      where: { instructorId: userId, statementId: null },
      include: entryInclude,
      orderBy: [{ startedAt: 'desc' }, { id: 'desc' }],
    }),
    db.course.findMany({
      where: selectableCourses(userId),
      select: { id: true, title: true, level: true },
      orderBy: [{ title: 'asc' }, { id: 'asc' }],
    }),
  ]);
  const now = new Date();
  const running = entries.find((entry) => !entry.endedAt);
  const finished = entries.filter((entry) => entry.endedAt).map((entry) => toEntry(entry, now));
  return {
    hourlyRateAr: user.hourlyRateAr,
    running: running ? toEntry(running, now) : null,
    entries: finished,
    totalSeconds: finished.reduce((total, entry) => total + entry.seconds, 0),
    totalAr: finished.reduce((total, entry) => total + entry.amountAr, 0),
    serverNow: now.toISOString(),
    courses,
  };
}

export async function setRate(userId: number, hourlyRateAr: number): Promise<Timesheet> {
  await db.user.update({ where: { id: userId }, data: { hourlyRateAr } });
  return timesheet(userId);
}

/**
 * Verrou sur le formateur : deux demandes simultanées ne peuvent pas lancer deux
 * chronomètres, saisir deux sessions qui se chevauchent ou facturer deux fois.
 */
async function lockInstructor(tx: Tx, userId: number) {
  await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId} FOR UPDATE`;
  const user = await tx.user.findUniqueOrThrow({
    where: { id: userId },
    select: { hourlyRateAr: true },
  });
  return user.hourlyRateAr;
}

function requireRate(rate: number | null): number {
  if (rate === null) throw conflict('Indiquez d’abord votre taux horaire.', 'rate_required');
  return rate;
}

async function checkCourse(tx: Tx, userId: number, courseId: number | null | undefined) {
  if (!courseId) return null;
  const course = await tx.course.findFirst({
    where: { id: courseId, ...selectableCourses(userId) },
    select: { id: true },
  });
  if (!course) {
    throw new HttpError(400, 'validation_error', 'Formation inconnue.', {
      courseId: 'Formation inconnue.',
    });
  }
  return course.id;
}

export async function startTimer(userId: number, input: TimerStartInput): Promise<Timesheet> {
  await db.$transaction(async (tx) => {
    const rateAr = requireRate(await lockInstructor(tx, userId));
    const running = await tx.timeEntry.findFirst({
      where: { instructorId: userId, endedAt: null },
    });
    if (running) throw conflict('Un chronomètre tourne déjà.', 'timer_running');
    await tx.timeEntry.create({
      data: {
        instructorId: userId,
        courseId: await checkCourse(tx, userId, input.courseId),
        note: input.note ?? '',
        startedAt: new Date(),
        rateAr,
        source: 'TIMER',
      },
    });
  });
  return timesheet(userId);
}

export type StopOutcome = 'saved' | 'capped' | 'discarded';

export async function stopTimer(userId: number) {
  const outcome = await db.$transaction(async (tx): Promise<StopOutcome> => {
    await lockInstructor(tx, userId);
    const running = await tx.timeEntry.findFirst({
      where: { instructorId: userId, endedAt: null },
    });
    if (!running) throw conflict('Aucun chronomètre en cours.', 'no_timer');

    const now = new Date();
    const seconds = secondsBetween(running.startedAt, now);
    if (seconds < MIN_SESSION_SECONDS) {
      await tx.timeEntry.delete({ where: { id: running.id } });
      return 'discarded';
    }
    // Chronomètre oublié : la session est limitée à la durée maximale.
    const capped = seconds > MAX_SESSION_SECONDS;
    const endedAt = capped
      ? new Date(running.startedAt.getTime() + MAX_SESSION_SECONDS * 1000)
      : now;
    await tx.timeEntry.update({ where: { id: running.id }, data: { endedAt } });
    return capped ? 'capped' : 'saved';
  });
  return { outcome, timesheet: await timesheet(userId) };
}

const invalidTime = (message: string) =>
  new HttpError(400, 'validation_error', message, { endedAt: message });

export async function addManualEntry(userId: number, input: ManualEntryInput): Promise<Timesheet> {
  const startedAt = new Date(input.startedAt);
  const endedAt = new Date(input.endedAt);
  const seconds = Math.floor((endedAt.getTime() - startedAt.getTime()) / 1000);
  if (seconds < MIN_SESSION_SECONDS) throw invalidTime('La fin doit suivre le début.');
  if (seconds > MAX_SESSION_SECONDS) throw invalidTime('Une session dure 12 heures au maximum.');
  if (endedAt.getTime() > Date.now() + 60_000) {
    throw invalidTime('Impossible de déclarer des heures à venir.');
  }

  await db.$transaction(async (tx) => {
    const rateAr = requireRate(await lockInstructor(tx, userId));
    const overlap = await tx.timeEntry.findFirst({
      where: {
        instructorId: userId,
        startedAt: { lt: endedAt },
        OR: [{ endedAt: null }, { endedAt: { gt: startedAt } }],
      },
    });
    if (overlap) {
      throw conflict('Cette période chevauche une session déjà enregistrée.', 'overlap');
    }
    await tx.timeEntry.create({
      data: {
        instructorId: userId,
        courseId: await checkCourse(tx, userId, input.courseId),
        note: input.note ?? '',
        startedAt,
        endedAt,
        rateAr,
        source: 'MANUAL',
      },
    });
  });
  return timesheet(userId);
}

/** Retire une session (ou annule le chronomètre) tant qu'elle n'est sur aucun relevé. */
export async function deleteEntry(userId: number, id: number): Promise<Timesheet> {
  const { count } = await db.timeEntry.deleteMany({
    where: { id, instructorId: userId, statementId: null },
  });
  if (count === 0) throw notFound('Session introuvable ou déjà envoyée.');
  return timesheet(userId);
}

const statementInclude = { instructor: { select: { id: true, name: true, email: true } } } as const;
type StatementRecord = Prisma.PaymentStatementGetPayload<{ include: typeof statementInclude }>;

const toStatement = (statement: StatementRecord): Statement => ({
  id: statement.id,
  instructor: statement.instructor,
  status: statement.status,
  totalSeconds: statement.totalSeconds,
  totalAr: statement.totalAr,
  lines: statement.lines as unknown as StatementLine[],
  submittedAt: statement.submittedAt.toISOString(),
  decidedAt: statement.decidedAt?.toISOString() ?? null,
  method: statement.method,
  reference: statement.reference,
  rejectionReason: statement.rejectionReason,
  receivedAt: statement.receivedAt?.toISOString() ?? null,
});

export async function listStatements(where: {
  instructorId?: number;
  status?: StatementStatus;
}): Promise<Statement[]> {
  const statements = await db.paymentStatement.findMany({
    where,
    include: statementInclude,
    orderBy: [{ submittedAt: 'desc' }, { id: 'desc' }],
    take: 200,
  });
  return statements.map(toStatement);
}

export async function createStatement(userId: number, input: StatementCreateInput) {
  const ids = [...new Set(input.entryIds)];
  await db.$transaction(async (tx) => {
    await lockInstructor(tx, userId);
    const records = await tx.timeEntry.findMany({
      where: { id: { in: ids }, instructorId: userId, statementId: null, endedAt: { not: null } },
      include: entryInclude,
      orderBy: [{ startedAt: 'asc' }, { id: 'asc' }],
    });
    const entries = records.map((record) => toEntry(record));
    const totalAr = entries.reduce((total, entry) => total + entry.amountAr, 0);
    if (entries.length !== ids.length || totalAr !== input.expectedTotalAr) {
      throw conflict('Vos sessions ont changé : vérifiez le montant puis renvoyez.', 'stale');
    }
    const lines: StatementLine[] = entries.map(({ id: _, endedAt, ...line }) => ({
      ...line,
      endedAt: endedAt!,
    }));
    const statement = await tx.paymentStatement.create({
      data: {
        instructorId: userId,
        totalSeconds: entries.reduce((total, entry) => total + entry.seconds, 0),
        totalAr,
        lines: lines as unknown as Prisma.InputJsonValue,
      },
    });
    await tx.timeEntry.updateMany({
      where: { id: { in: ids } },
      data: { statementId: statement.id },
    });
  });
  return listStatements({ instructorId: userId });
}

/** Dernière étape : le formateur confirme avoir reçu le paiement. */
export async function confirmReception(userId: number, id: number) {
  const { count } = await db.paymentStatement.updateMany({
    where: { id, instructorId: userId, status: 'PAID' },
    data: { status: 'RECEIVED', receivedAt: new Date() },
  });
  if (count === 0) throw conflict('Ce relevé n’attend pas de confirmation.', 'wrong_status');
  return listStatements({ instructorId: userId });
}

/** Personne ne valide son propre paiement. */
async function requireDecidable(admin: User, id: number) {
  const statement = await db.paymentStatement.findUnique({
    where: { id },
    select: { instructorId: true },
  });
  if (!statement) throw notFound('Relevé introuvable.');
  if (statement.instructorId === admin.id) {
    throw forbidden('Un autre administrateur doit traiter votre propre relevé.');
  }
}

const alreadyDecided = () => conflict('Ce relevé a déjà été traité.', 'wrong_status');

export async function payStatement(admin: User, id: number, input: PaymentInput) {
  await requireDecidable(admin, id);
  // La condition sur le statut rend l'opération sûre même en double clic.
  const { count } = await db.paymentStatement.updateMany({
    where: { id, status: 'SUBMITTED' },
    data: {
      status: 'PAID',
      method: input.method,
      reference: input.reference ?? '',
      decidedById: admin.id,
      decidedAt: new Date(),
    },
  });
  if (count === 0) throw alreadyDecided();
  return listStatements({});
}

export async function rejectStatement(admin: User, id: number, reason: string) {
  await requireDecidable(admin, id);
  await db.$transaction(async (tx) => {
    const { count } = await tx.paymentStatement.updateMany({
      where: { id, status: 'SUBMITTED' },
      data: {
        status: 'REJECTED',
        rejectionReason: reason,
        decidedById: admin.id,
        decidedAt: new Date(),
      },
    });
    if (count === 0) throw alreadyDecided();
    // Les sessions redeviennent modifiables ; le relevé garde sa copie.
    await tx.timeEntry.updateMany({ where: { statementId: id }, data: { statementId: null } });
  });
  return listStatements({});
}
