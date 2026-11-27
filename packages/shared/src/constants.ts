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

export const NOTIFICATION_TYPES = ['SESSION_STARTED', 'CALL_WAITING'] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];
