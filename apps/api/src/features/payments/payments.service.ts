/** Règlements des apprenants : enregistrés par le formateur du cours ou un administrateur. */
import {
  formatAmount,
  PAYMENT_METHODS,
  type Billing,
  type LearnerPaymentInput,
  type PaymentAccount,
  type PaymentDashboard,
  type PaymentRecord,
  type User,
} from '@formeo/shared';
import { db, type Tx } from '../../db.js';
import { avatarUrl } from '../../lib/avatar.js';
import { conflict, HttpError, notFound } from '../../lib/errors.js';
import { courseBilling, courseCardInclude } from '../catalog/course-card.js';
import { assertOpen } from '../catalog/visibility.js';
import { lockEnrollment } from '../learning/progress.js';
import { followedBy } from '../study/followed.js';
import { billingOf, moduleBalances } from './balance.js';
import { billingInclude, followedFrom } from './followed.js';

const toRecord = (
  payment: {
    id: number;
    moduleTitle: string;
    amountAr: number;
    method: PaymentRecord['method'];
    reference: string;
    paidOn: Date;
    recordedById: number | null;
    cancelledAt: Date | null;
  },
  authors: { id: number; name: string }[],
): PaymentRecord => ({
  id: payment.id,
  moduleTitle: payment.moduleTitle || null,
  amountAr: payment.amountAr,
  method: payment.method,
  reference: payment.reference,
  paidOn: payment.paidOn.toISOString().slice(0, 10),
  recordedBy:
    authors.find((author) => author.id === payment.recordedById)?.name ?? 'Compte supprimé',
  cancelledAt: payment.cancelledAt?.toISOString() ?? null,
});

const authorsOf = (tx: Tx, payments: { recordedById: number | null }[]) =>
  tx.user.findMany({
    where: { id: { in: payments.flatMap((p) => (p.recordedById ? [p.recordedById] : [])) } },
    select: { id: true, name: true },
  });

async function accountOf(tx: Tx, enrollmentId: number): Promise<PaymentAccount> {
  // Des requêtes simples, l'une après l'autre : une transaction n'a qu'une connexion, que des
  // relations chargées ensemble se disputeraient.
  const enrollment = await tx.enrollment.findUniqueOrThrow({ where: { id: enrollmentId } });
  const learner = await tx.user.findUniqueOrThrow({
    where: { id: enrollment.userId },
    select: { name: true },
  });
  const course = await tx.course.findUniqueOrThrow({
    where: { id: enrollment.courseId },
    select: { title: true, instructorId: true },
  });
  const { hourlyRateAr } = await tx.user.findUniqueOrThrow({
    where: { id: course.instructorId },
    select: { hourlyRateAr: true },
  });
  const rows = await tx.module.findMany({
    where: { courseId: enrollment.courseId },
    orderBy: [{ position: 'asc' }, { id: 'asc' }],
  });
  const lessons = await tx.lesson.findMany({
    where: { moduleId: { in: rows.map((module) => module.id) } },
    select: { id: true, moduleId: true, durationMinutes: true },
  });
  const modules = rows.map((module) => ({
    ...module,
    lessons: lessons.filter((lesson) => lesson.moduleId === module.id),
  }));
  const progress = await tx.lessonProgress.findMany({
    where: { enrollmentId },
    select: { lessonId: true },
  });
  const chapterTimes = await tx.chapterTime.findMany({ where: { enrollmentId } });
  const studySessions = await tx.studySession.findMany({
    where: { enrollmentId, endedAt: null },
  });
  const payments = await tx.learnerPayment.findMany({
    where: { enrollmentId },
    orderBy: [{ paidOn: 'desc' }, { id: 'desc' }],
  });
  const authors = await authorsOf(tx, payments);
  const work = followedFrom({
    completedAt: enrollment.completedAt,
    progress,
    chapterTimes,
    studySessions,
    payments: payments.filter((payment) => !payment.cancelledAt),
  });
  return {
    learnerName: learner.name,
    courseTitle: course.title,
    billing: billingOf(modules, hourlyRateAr, work),
    ...moduleBalances(modules, hourlyRateAr, work),
    records: payments.map((payment) => toRecord(payment, authors)),
  };
}

/** Les six derniers mois, le mois en cours compris. */
function lastMonths(now: Date): string[] {
  return Array.from({ length: 6 }, (_, i) =>
    new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5 + i, 1))
      .toISOString()
      .slice(0, 7),
  );
}

/** Toutes les inscriptions et tous les règlements que cette personne suit. */
export async function dashboard(user: User): Promise<PaymentDashboard> {
  const enrollments = await db.enrollment.findMany({
    where: followedBy(user),
    orderBy: { id: 'desc' },
    include: {
      ...billingInclude,
      user: { select: { name: true, avatarKey: true } },
      course: { include: courseCardInclude },
    },
  });
  const payments = await db.learnerPayment.findMany({
    where: { enrollment: followedBy(user) },
    orderBy: [{ paidOn: 'desc' }, { id: 'desc' }],
  });
  const authors = await authorsOf(db, payments);
  const now = new Date();
  const active = payments.filter((payment) => !payment.cancelledAt);
  const lastPaid = new Map<number, string>();
  for (const payment of active) {
    if (!lastPaid.has(payment.enrollmentId)) {
      lastPaid.set(payment.enrollmentId, payment.paidOn.toISOString().slice(0, 10));
    }
  }
  const accounts = enrollments.map((enrollment) => ({
    enrollmentId: enrollment.id,
    userId: enrollment.userId,
    learnerName: enrollment.user.name,
    avatarUrl: avatarUrl(enrollment.user.avatarKey),
    courseTitle: enrollment.course.title,
    billing: courseBilling(enrollment.course, enrollment),
    lastPaidOn: lastPaid.get(enrollment.id) ?? null,
  }));
  const sum = (list: { amountAr: number }[]) => list.reduce((t, p) => t + p.amountAr, 0);
  const total = (pick: (b: Billing) => number) =>
    accounts.reduce((t, account) => t + pick(account.billing), 0);
  const byId = new Map(accounts.map((account) => [account.enrollmentId, account]));
  return {
    totals: {
      billedAr: total((b) => b.billedAr ?? 0),
      paidAr: sum(active),
      lateAr: total((b) => b.lateAr ?? 0),
      advanceAr: total((b) => (b.billedAr === null ? 0 : Math.max(0, b.paidAr - b.billedAr))),
      lateCount: accounts.filter((account) => account.billing.lateAr).length,
      accountCount: accounts.length,
      unpricedCount: accounts.filter((account) => account.billing.billedAr === null).length,
    },
    months: lastMonths(now).map((month) => {
      const inMonth = active.filter((p) => p.paidOn.toISOString().startsWith(month));
      return { month, amountAr: sum(inMonth), count: inMonth.length };
    }),
    methods: PAYMENT_METHODS.map((method) => {
      const used = active.filter((p) => p.method === method);
      return { method, amountAr: sum(used), count: used.length };
    }),
    accounts,
    records: payments.slice(0, 100).map((payment) => {
      const account = byId.get(payment.enrollmentId)!;
      return {
        ...toRecord(payment, authors),
        enrollmentId: payment.enrollmentId,
        learnerName: account.learnerName,
        courseTitle: account.courseTitle,
      };
    }),
  };
}

/** L'inscription, si cette personne suit le compte de son apprenant. */
async function followed(user: User, enrollmentId: number) {
  const enrollment = await db.enrollment.findFirst({
    where: { id: enrollmentId, ...followedBy(user) },
    select: { id: true, courseId: true },
  });
  if (!enrollment) throw notFound('Apprenant introuvable.');
  return enrollment;
}

export async function learnerAccount(user: User, enrollmentId: number) {
  await followed(user, enrollmentId);
  return accountOf(db, enrollmentId);
}

export async function ownAccount(userId: number, slug: string) {
  const enrollment = await db.enrollment.findFirst({
    where: { userId, course: { slug, deletedAt: null } },
    select: { id: true, courseId: true },
  });
  if (!enrollment) throw notFound('Inscription introuvable.');
  await assertOpen(db, enrollment.courseId, userId);
  return accountOf(db, enrollment.id);
}

/** Un jour au plus tard « demain », quel que soit le fuseau du poste. */
const latestDay = () => new Date(Date.now() + 36 * 3600_000).toISOString().slice(0, 10);

export async function recordPayment(
  user: User,
  enrollmentId: number,
  input: LearnerPaymentInput & { moduleId: number | null; reference: string },
): Promise<PaymentAccount> {
  await followed(user, enrollmentId);
  if (input.paidOn > latestDay()) {
    throw new HttpError(400, 'future_date', 'La date du règlement ne peut pas être future.', {
      paidOn: 'La date ne peut pas être future.',
    });
  }
  return db.$transaction(async (tx) => {
    // Deux encaissements simultanés ne doivent pas dépasser le reste à payer.
    await lockEnrollment(tx, enrollmentId);
    const account = await accountOf(tx, enrollmentId);
    const module = account.modules.find((line) => line.moduleId === input.moduleId);
    if (input.moduleId !== null && !module) throw notFound('Module introuvable.');

    // Le temps facturé, ou l'estimation tant que la formation est en cours.
    const remaining = module ? module.payableAr : account.payableAr;
    if (remaining !== null && input.amountAr > remaining) {
      throw conflict(
        remaining <= 0
          ? module
            ? 'Rien à encaisser pour ce module.'
            : 'Rien à encaisser pour cette formation.'
          : `Le montant dépasse le reste à payer (${formatAmount(remaining)}).`,
        'over_payment',
      );
    }
    await tx.learnerPayment.create({
      data: {
        enrollmentId,
        moduleId: module?.moduleId ?? null,
        moduleTitle: module?.title ?? '',
        amountAr: input.amountAr,
        method: input.method,
        reference: input.reference,
        paidOn: new Date(`${input.paidOn}T00:00:00Z`),
        recordedById: user.id,
      },
    });
    return accountOf(tx, enrollmentId);
  });
}

/** L'enregistrement reste dans l'historique, mais ne compte plus. */
export async function cancelPayment(
  user: User,
  enrollmentId: number,
  paymentId: number,
): Promise<PaymentAccount> {
  await followed(user, enrollmentId);
  const { count } = await db.learnerPayment.updateMany({
    where: { id: paymentId, enrollmentId, cancelledAt: null },
    data: { cancelledAt: new Date(), cancelledById: user.id },
  });
  if (!count) throw notFound('Règlement introuvable ou déjà annulé.');
  return accountOf(db, enrollmentId);
}
