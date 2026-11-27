import { z } from 'zod';
import {
  CALL_DECISIONS,
  COURSE_SORTS,
  ENROLLMENT_SORTS,
  ENROLLMENT_STATUSES,
  LESSON_TYPES,
  LEVELS,
  MAX_HOURLY_RATE,
  MIN_HOURLY_RATE,
  PAYMENT_METHODS,
  ROLES,
} from './constants.js';

const text = (min: number, max: number) =>
  z
    .string()
    .trim()
    .min(min, min === 1 ? 'Ce champ est obligatoire.' : `${min} caractères minimum.`)
    .max(max, `${max} caractères maximum.`);

const optionalText = (max: number) => z.string().trim().max(max, `${max} caractères maximum.`);

const email = z.string().trim().toLowerCase().pipe(z.email('Adresse e-mail invalide.').max(200));

export const registerSchema = z.object({
  name: text(2, 80),
  email,
  password: z
    .string()
    .min(8, '8 caractères minimum.')
    // bcrypt ignore tout ce qui dépasse 72 octets.
    .refine((value) => new TextEncoder().encode(value).length <= 72, '72 caractères maximum.'),
});

export const loginSchema = z.object({
  email,
  password: z.string().min(1, 'Ce champ est obligatoire.').max(200),
});

export const courseQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  category: z.string().trim().max(80).optional(),
  level: z.enum(LEVELS).optional(),
  sort: z.enum(COURSE_SORTS).default('popular'),
  page: z.coerce.number().int().min(1).max(1000).default(1),
  pageSize: z.coerce.number().int().min(1).max(48).default(12),
});

export const reviewSchema = z.object({
  rating: z.number().int().min(1, 'Choisissez une note.').max(5),
  comment: optionalText(2000).default(''),
});

const stringList = (maxItems: number) => z.array(text(1, 200)).max(maxItems);

export const courseCreateSchema = z.object({
  title: text(5, 120),
  subtitle: text(10, 200),
  categoryId: z.number().int().positive('Choisissez une catégorie.'),
  level: z.enum(LEVELS),
});

export const courseUpdateSchema = courseCreateSchema
  .extend({
    description: optionalText(5000),
    language: text(2, 40),
    outcomes: stringList(12),
    skills: stringList(15),
    published: z.boolean(),
    /** Afficher le prix de l'heure dans les listes (masqué par défaut). */
    showPriceInLists: z.boolean(),
    sessionCount: z.number().int('Nombre entier.').min(0, 'Nombre positif.').max(200),
    prerequisites: optionalText(500),
    deliverable: optionalText(500),
    certificateEnabled: z.boolean(),
  })
  .partial();

/** Tarif d'une heure, en ariary : celui d'un formateur ou d'un module. */
const hourlyRate = z
  .number('Indiquez un montant.')
  .int('Montant entier, sans centimes.')
  .min(MIN_HOURLY_RATE, `${MIN_HOURLY_RATE.toLocaleString('fr-FR')} Ar minimum.`)
  .max(MAX_HOURLY_RATE, `${MAX_HOURLY_RATE.toLocaleString('fr-FR')} Ar maximum.`);

export const moduleSchema = z.object({
  title: text(2, 120),
  description: optionalText(500).default(''),
  /** Null : le tarif du formateur ; absent : inchangé. */
  hourlyRateAr: hourlyRate.nullable().optional(),
});

export const priceDisplaySchema = z.object({ show: z.boolean() });

export const enrollmentQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  status: z.enum(ENROLLMENT_STATUSES).default('all'),
  level: z.enum(LEVELS).optional(),
  category: z.string().trim().max(80).optional(),
  sort: z.enum(ENROLLMENT_SORTS).default('recent'),
  page: z.coerce.number().int().min(1).max(1000).default(1),
  pageSize: z.coerce.number().int().min(1).max(48).default(12),
});

export const folderSchema = z.object({ name: text(1, 60) });
export const invitationSchema = z.object({ email });

export const choiceSchema = z.object({
  label: text(1, 300),
  isCorrect: z.boolean(),
});

export const questionSchema = z.object({
  prompt: text(3, 500),
  explanation: optionalText(1000).default(''),
  choices: z
    .array(choiceSchema)
    .min(2, 'Au moins deux réponses.')
    .max(8, 'Huit réponses maximum.')
    .refine(
      (choices) => choices.filter((choice) => choice.isCorrect).length === 1,
      'Il faut exactement une bonne réponse.',
    ),
});

const httpUrl = z.url({ protocol: /^https?$/, error: 'Adresse http(s) invalide.' }).max(500);

export const lessonSchema = z
  .object({
    title: text(2, 160),
    type: z.enum(LESSON_TYPES),
    durationMinutes: z.number().int().min(1, '1 minute minimum.').max(600),
    content: optionalText(30000).default(''),
    videoUrl: z.union([httpUrl, z.literal('')]).nullish(),
    questions: z.array(questionSchema).max(40).default([]),
  })
  .superRefine((lesson, context) => {
    if (lesson.type === 'VIDEO' && !lesson.videoUrl) {
      context.addIssue({
        code: 'custom',
        path: ['videoUrl'],
        message: 'Une leçon vidéo a besoin d’une adresse de vidéo.',
      });
    }
    if (lesson.type === 'QUIZ' && lesson.questions.length === 0) {
      context.addIssue({
        code: 'custom',
        path: ['questions'],
        message: 'Un quiz a besoin d’au moins une question.',
      });
    }
  });

export const moveSchema = z.object({ direction: z.enum(['up', 'down']) });

export const quizSubmitSchema = z.object({
  /** Identifiant de question → identifiant de la réponse choisie. */
  answers: z.record(z.string(), z.number().int().positive()),
});

export const roleSchema = z.object({ role: z.enum(ROLES) });

export const rateSchema = z.object({ hourlyRateAr: hourlyRate });

const work = {
  courseId: z.number().int().positive().nullish(),
  note: optionalText(200).default(''),
};

export const timerStartSchema = z.object(work);

const instant = z.iso.datetime({ offset: true, error: 'Date ou heure invalide.' });

export const manualEntrySchema = z.object({ ...work, startedAt: instant, endedAt: instant });

/** Le formateur confirme exactement les sessions et le montant qu'il a sous les yeux. */
export const statementCreateSchema = z.object({
  entryIds: z.array(z.number().int().positive()).min(1, 'Aucune session à envoyer.').max(500),
  expectedTotalAr: z.number().int().min(0),
});

export const paymentSchema = z.object({
  method: z.enum(PAYMENT_METHODS, 'Choisissez un moyen de paiement.'),
  reference: optionalText(100).default(''),
});

export const rejectSchema = z.object({ reason: text(3, 500) });

export type RegisterInput = z.input<typeof registerSchema>;
export type LoginInput = z.input<typeof loginSchema>;
export type CourseQuery = z.output<typeof courseQuerySchema>;
export type EnrollmentQuery = z.output<typeof enrollmentQuerySchema>;
export type ReviewInput = z.input<typeof reviewSchema>;
export type CourseCreateInput = z.input<typeof courseCreateSchema>;
export type CourseUpdateInput = z.input<typeof courseUpdateSchema>;
export type ModuleInput = z.input<typeof moduleSchema>;
export type LessonInput = z.input<typeof lessonSchema>;
export type LessonData = z.output<typeof lessonSchema>;
export type RateInput = z.input<typeof rateSchema>;
export type TimerStartInput = z.input<typeof timerStartSchema>;
export type ManualEntryInput = z.input<typeof manualEntrySchema>;
export type StatementCreateInput = z.input<typeof statementCreateSchema>;
export type PaymentInput = z.input<typeof paymentSchema>;

/** Message de négociation d'un appel vidéo, relayé tel quel à un participant. */
const negotiationSchema = z.union([
  z.strictObject({
    description: z.object({
      type: z.enum(['offer', 'answer', 'pranswer', 'rollback']),
      sdp: z.string().max(100_000).optional(),
    }),
  }),
  z.strictObject({
    candidate: z
      .object({
        candidate: z.string().max(2000),
        sdpMid: z.string().max(100).nullish(),
        sdpMLineIndex: z.number().int().min(0).max(100).nullish(),
        usernameFragment: z.string().max(256).nullish(),
      })
      .nullable(),
  }),
]);
export type SignalMessage = z.output<typeof negotiationSchema>;
const id = z.number().int().positive();
export const signalSchema = z.object({ to: id, message: negotiationSchema });

const coordinate = z.number().min(0).max(1_000_000);

/** Signal du lecteur : la leçon affichée situe le chapitre chronométré. */
export const studyPingSchema = z.object({ lessonId: z.number().int().positive().optional() });
export const studyStopSchema = z.object({ paused: z.boolean().default(false) });

/** Page partagée : la leçon affichée, la position et les onglets ouverts. */
export const viewSchema = z.object({
  lessonId: id,
  /** Haut de la zone visible, en unités de la page. */
  top: coordinate,
  /** Exemples dont l'onglet « Code » est ouvert. */
  codeTabs: z.array(z.number().int().min(0).max(50)).max(50),
});
export type ViewState = z.output<typeof viewSchema>;

/** Pointeur et texte surligné d'un participant. */
export const cursorSchema = z.object({
  pointer: z.object({ x: coordinate, y: coordinate }).nullable(),
  /** Texte surligné, en positions de caractères dans la page. */
  selection: z.object({ start: coordinate, end: coordinate }).nullable(),
});
export type CursorState = z.output<typeof cursorSchema>;

/** Hauteur de page qu'un écran peut montrer : tous affichent la plus petite. */
export const frameSchema = z.object({ height: z.number().min(100).max(100_000) });

const answers = z
  .record(z.string().max(12), id)
  .refine((value) => Object.keys(value).length <= 40, 'Trop de réponses.');

/** Test partagé : une réponse cochée, ou toutes les réponses (pour recommencer). */
export const quizChangeSchema = z.union([
  z.strictObject({ lessonId: id, questionId: id, choiceId: id }),
  z.strictObject({ lessonId: id, answers }),
]);
export type QuizChange = z.output<typeof quizChangeSchema>;

export const callDecisionSchema = z.object({ decision: z.enum(CALL_DECISIONS) });
