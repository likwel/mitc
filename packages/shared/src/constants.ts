export const ROLES = ['STUDENT', 'INSTRUCTOR', 'ADMIN'] as const;
export type Role = (typeof ROLES)[number];

export const LEVELS = ['BEGINNER', 'INTERMEDIATE', 'ADVANCED', 'EXPERT'] as const;
export type Level = (typeof LEVELS)[number];

export const LESSON_TYPES = ['VIDEO', 'READING', 'QUIZ'] as const;
export type LessonType = (typeof LESSON_TYPES)[number];

export const COURSE_SORTS = [
  'popular',
  'recent',
  'rating',
  'title',
  'level',
  'price_asc',
  'price_desc',
  'duration_asc',
  'duration_desc',
] as const;
export type CourseSort = (typeof COURSE_SORTS)[number];

export const ROLE_LABELS: Record<Role, string> = {
  STUDENT: 'Apprenant',
  INSTRUCTOR: 'Formateur',
  ADMIN: 'Administrateur',
};

export const LEVEL_LABELS: Record<Level, string> = {
  BEGINNER: 'Débutant',
  INTERMEDIATE: 'Intermédiaire',
  ADVANCED: 'Avancé',
  EXPERT: 'Expert',
};

export const LESSON_TYPE_LABELS: Record<LessonType, string> = {
  VIDEO: 'Vidéo',
  READING: 'Lecture',
  QUIZ: 'Quiz',
};

export const SORT_LABELS: Record<CourseSort, string> = {
  popular: 'Les plus populaires',
  rating: 'Les mieux notées',
  recent: 'Les plus récentes',
  title: 'Titre (A → Z)',
  level: 'Niveau (débutant → expert)',
  price_asc: 'Prix par heure croissant',
  price_desc: 'Prix par heure décroissant',
  duration_asc: 'Durée la plus courte',
  duration_desc: 'Durée la plus longue',
};

export const ENROLLMENT_STATUSES = ['all', 'active', 'todo', 'done'] as const;
export type EnrollmentStatus = (typeof ENROLLMENT_STATUSES)[number];
export const ENROLLMENT_STATUS_LABELS: Record<EnrollmentStatus, string> = {
  all: 'Toutes',
  active: 'En cours',
  todo: 'À commencer',
  done: 'Terminées',
};

export const ENROLLMENT_SORTS = ['recent', 'progress', 'title'] as const;
export type EnrollmentSort = (typeof ENROLLMENT_SORTS)[number];
export const ENROLLMENT_SORT_LABELS: Record<EnrollmentSort, string> = {
  recent: 'Inscription la plus récente',
  progress: 'Progression la plus avancée',
  title: 'Titre (A → Z)',
};

/** Visioconférence : chaque participant envoie son image à tous les autres. */
export const MAX_CALL_PARTICIPANTS = 6;
/**
 * Ardoise de la salle de cours. La feuille remplit la place disponible sur chaque écran ; cette
 * zone centrale est visible partout, et la vue s'élargit pour montrer ce qui est écrit autour.
 */
export const BOARD_WIDTH = 600;
export const BOARD_HEIGHT = 600;
/** Distance maximale d'un point au bord de la zone centrale. */
export const BOARD_MARGIN = 3000;
export const BOARD_COLORS = [
  '#111827',
  '#1d4ed8',
  '#dc2626',
  '#15803d',
  '#ea580c',
  '#7c3aed',
  '#0f766e',
  '#6b7280',
  '#facc15',
] as const;
export type BoardColor = (typeof BOARD_COLORS)[number];
export const BOARD_COLOR_LABELS: Record<BoardColor, string> = {
  '#111827': 'Noir',
  '#1d4ed8': 'Bleu',
  '#dc2626': 'Rouge',
  '#15803d': 'Vert',
  '#ea580c': 'Orange',
  '#7c3aed': 'Violet',
  '#0f766e': 'Turquoise',
  '#6b7280': 'Gris',
  '#facc15': 'Jaune',
};
export const MAX_BOARD_PAGES = 12;
export const MAX_PAGE_ELEMENTS = 1500;
export const MAX_STROKE_POINTS = 4000;
/** Toutes pages réunies : l'ardoise d'une salle reste en mémoire sur le serveur. */
export const MAX_BOARD_POINTS = 300_000;
export const MAX_BOARD_TEXT = 1000;
export const MAX_PAGE_NAME = 40;
export const MAX_ELEMENTS_PER_SEND = 100;
/** Points transmis en une fois pendant le tracé. */
export const MAX_POINTS_PER_SEND = 400;

/** Carnet personnel d'une formation. */
export const MAX_NOTE_LENGTH = 20_000;

/** Photo de profil : réduite par le navigateur avant l'envoi. */
export const AVATAR_SIZE = 256;
export const MAX_AVATAR_BYTES = 200_000;

/** Sort d'un e-mail : parti, sans serveur d'envoi, ou refusé. */
export type MailStatus = 'SENT' | 'NOT_CONFIGURED' | 'FAILED';

export const MIN_PAYMENT_AR = 100;
export const MAX_PAYMENT_AR = 100_000_000;

/**
 * Situation d'une inscription. « Impayé » : du temps facturé n'est pas réglé. « À jour » : rien
 * en retard, la formation est en cours. « Soldé » : plus rien à encaisser.
 */
export const PAYMENT_STATUSES = ['LATE', 'OPEN', 'PAID', 'UNPRICED'] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];
export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  LATE: 'Impayé',
  OPEN: 'À jour',
  PAID: 'Soldé',
  UNPRICED: 'Tarif non défini',
};

export function paymentStatus(billing: {
  billedAr: number | null;
  totalAr: number | null;
  paidAr: number;
  lateAr: number | null;
  completed: boolean;
}): PaymentStatus {
  const { billedAr, totalAr, paidAr, lateAr, completed } = billing;
  if (lateAr) return 'LATE';
  if (billedAr === null) return 'UNPRICED';
  // Formation terminée : le facturé est définitif.
  if (completed) return 'PAID';
  if (totalAr === null) return 'UNPRICED';
  // En cours : soldée si l'avance couvre l'estimation et le temps déjà passé.
  return paidAr >= Math.max(totalAr, billedAr) ? 'PAID' : 'OPEN';
}

export const MODULE_PAYMENT_STATUSES = [
  'NONE',
  'UNPAID',
  'PARTIAL',
  'PAID',
  'ADVANCE',
  'UNPRICED',
] as const;
export type ModulePaymentStatus = (typeof MODULE_PAYMENT_STATUSES)[number];
export const MODULE_PAYMENT_LABELS: Record<ModulePaymentStatus, string> = {
  NONE: 'Rien à payer',
  UNPAID: 'Non payé',
  PARTIAL: 'Partiel',
  PAID: 'Payé',
  ADVANCE: 'Avance',
  UNPRICED: 'Tarif non défini',
};

/** Longueur d'un message de la discussion d'une salle de cours. */
export const MAX_CHAT_LENGTH = 500;
/** Ce que le formateur décide pour un apprenant, en salle de cours. */
export const CALL_DECISIONS = ['admit', 'reject', 'grant', 'refuse', 'revoke'] as const;
export type CallDecision = (typeof CALL_DECISIONS)[number];

/** Dossiers de favoris. */
export const MAX_FOLDERS = 50;
export const MAX_FOLDER_COURSES = 200;
export const MAX_FOLDER_INVITATIONS = 50;
export const INVITATION_DAYS = 30;

/** Score minimal (en %) pour réussir un quiz. */
export const QUIZ_PASS_SCORE = 70;

/** Heures des formateurs : une session va d'une minute à douze heures. */
export const MIN_SESSION_SECONDS = 60;
export const MAX_SESSION_SECONDS = 12 * 3600;
/** Bornes du taux horaire d'un formateur, en ariary. */
export const MIN_HOURLY_RATE = 1_000;
export const MAX_HOURLY_RATE = 1_000_000;

export const ENTRY_SOURCES = ['TIMER', 'MANUAL'] as const;
export type EntrySource = (typeof ENTRY_SOURCES)[number];
export const ENTRY_SOURCE_LABELS: Record<EntrySource, string> = {
  TIMER: 'Chronomètre',
  MANUAL: 'Saisie manuelle',
};

export const STATEMENT_STATUSES = ['SUBMITTED', 'PAID', 'RECEIVED', 'REJECTED'] as const;
export type StatementStatus = (typeof STATEMENT_STATUSES)[number];
export const STATEMENT_STATUS_LABELS: Record<StatementStatus, string> = {
  SUBMITTED: 'En attente de paiement',
  PAID: 'Payé, réception à confirmer',
  RECEIVED: 'Paiement confirmé',
  REJECTED: 'Refusé',
};

export const PAYMENT_METHODS = ['MOBILE_MONEY', 'BANK_TRANSFER', 'CASH', 'CHECK'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];
export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  MOBILE_MONEY: 'Mobile money',
  BANK_TRANSFER: 'Virement bancaire',
  CASH: 'Espèces',
  CHECK: 'Chèque',
};

/** Séance d'un apprenant : le lecteur signale sa présence à intervalle régulier. */
export const STUDY_HEARTBEAT_SECONDS = 30;
/** Sans nouvelle pendant ce délai, la séance est considérée terminée. */
export const STUDY_TIMEOUT_SECONDS = 150;

/** Ce qui clôt une étape chronométrée. */
export const STEP_EXITS = ['LESSON', 'PAUSE', 'LEAVE', 'TIMEOUT'] as const;
export type StepExit = (typeof STEP_EXITS)[number];
export const STEP_EXIT_LABELS: Record<StepExit, string> = {
  LESSON: 'Changement de leçon',
  PAUSE: 'Pause',
  LEAVE: 'Sortie de la formation',
  TIMEOUT: 'Interruption (plus de signal)',
};

/** Réponse de l'API et texte affiché à qui n'a pas un compte apprenant. */
export const LEARNERS_ONLY_MESSAGE = 'Seuls les comptes apprenants peuvent suivre une formation.';

export const NOTIFICATION_TYPES = ['SESSION_STARTED', 'CALL_WAITING'] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

/** Montant en ariary ; l'unité ne passe pas seule à la ligne. */
export const formatAmount = (amount: number) => `${amount.toLocaleString('fr-FR')} Ar`;

/** Formes prêtes à poser, pour expliquer ou dessiner un algorithme. */
export const SHAPES = [
  'rectangle',
  'square',
  'circle',
  'ellipse',
  'pill',
  'diamond',
  'parallelogram',
  'triangle',
  'line',
  'arrow',
] as const;
export type ShapeKind = (typeof SHAPES)[number];
export const SHAPE_LABELS: Record<ShapeKind, string> = {
  rectangle: 'Rectangle (traitement)',
  square: 'Carré',
  circle: 'Rond',
  ellipse: 'Ellipse',
  pill: 'Début / Fin',
  diamond: 'Losange (décision)',
  parallelogram: 'Entrée / Sortie',
  triangle: 'Triangle',
  line: 'Ligne',
  arrow: 'Flèche',
};

/** Écritures proposées pour un texte au clavier. */
export const TEXT_FONTS = ['hand', 'sans', 'mono'] as const;
export type TextFont = (typeof TEXT_FONTS)[number];
export const TEXT_FONT_LABELS: Record<TextFont, string> = {
  hand: 'Manuscrite',
  sans: 'Simple',
  mono: 'Code',
};
export const MIN_TEXT_SIZE = 12;
export const MAX_TEXT_SIZE = 200;

/** Fonds d'une page de l'ardoise. */
export const BOARD_BACKGROUNDS = ['dots', 'grid', 'lines', 'plain'] as const;
export type BoardBackground = (typeof BOARD_BACKGROUNDS)[number];
export const BOARD_BACKGROUND_LABELS: Record<BoardBackground, string> = {
  dots: 'Points',
  grid: 'Quadrillage',
  lines: 'Lignes',
  plain: 'Uni',
};
