/** Réponses de l'API. Les dates sont des chaînes ISO 8601. */
import type {
  EntrySource,
  LessonType,
  Level,
  NotificationType,
  PaymentMethod,
  Role,
  StatementStatus,
} from './constants.js';
import type { CursorState, ViewState } from './schemas.js';

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    /** Chemin du champ (« questions.0.prompt ») → message. */
    fields?: Record<string, string>;
  };
}

export interface User {
  id: number;
  email: string;
  name: string;
  headline: string;
  role: Role;
}

export interface Category {
  id: number;
  slug: string;
  name: string;
  courseCount: number;
}

export interface CourseCard {
  id: number;
  slug: string;
  title: string;
  subtitle: string;
  level: Level;
  category: { slug: string; name: string };
  instructorName: string;
  ratingAvg: number;
  ratingCount: number;
  enrollmentCount: number;
  moduleCount: number;
  lessonCount: number;
  durationMinutes: number;
  /** Null : le créateur n'affiche pas le prix dans les listes. */
  price: PriceSummary | null;
  sessionCount: number;
}

/** Prix estimatif d'une formation, calculé module par module. */
export interface PriceSummary {
  /** Total ; null (« Non défini ») s'il manque le tarif d'un module. */
  totalAr: number | null;
  /** Tarifs horaires le plus bas et le plus haut des modules. */
  hourlyMinAr: number | null;
  hourlyMaxAr: number | null;
}

export interface CourseList {
  items: CourseCard[];
  total: number;
  page: number;
  pageSize: number;
}

export interface LessonOutline {
  id: number;
  title: string;
  type: LessonType;
  durationMinutes: number;
}

export interface ModuleOutline {
  id: number;
  title: string;
  description: string;
  lessons: LessonOutline[];
  /** Tarif horaire propre au module ; null quand celui du formateur s'applique. */
  ownRateAr: number | null;
  /** Tarif horaire appliqué ; null s'il n'est défini nulle part. */
  hourlyRateAr: number | null;
  /** Prix du module : tarif appliqué × durée. */
  priceAr: number | null;
}

export interface Review {
  id: number;
  userName: string;
  rating: number;
  comment: string;
  updatedAt: string;
}

export interface EnrollmentState {
  completedLessons: number;
  totalLessons: number;
  percent: number;
  completedAt: string | null;
  certificateCode: string | null;
  /** Première leçon non terminée (ou la première leçon du cours). */
  nextLessonId: number | null;
}

export interface CourseDetail extends CourseCard {
  /** Toujours renseigné sur la fiche, que les listes affichent le prix ou non. */
  price: PriceSummary;
  description: string;
  language: string;
  outcomes: string[];
  skills: string[];
  prerequisites: string;
  deliverable: string;
  published: boolean;
  updatedAt: string;
  instructor: { name: string; headline: string; courseCount: number };
  modules: ModuleOutline[];
  reviews: Review[];
  enrollment: EnrollmentState | null;
  myReview: Review | null;
  canEdit: boolean;
  /** Contenu fermé aux apprenants. */
  suspended: boolean;
  canReactivate: boolean;
  /** Le créateur délivre un certificat à la fin. */
  certificateEnabled: boolean;
}

export interface MyEnrollment {
  course: CourseCard;
  state: EnrollmentState;
  enrolledAt: string;
  suspended: boolean;
  nextLessonTitle: string | null;
}

/** Une page de « Mes formations », avec de quoi construire les filtres. */
export interface MyEnrollmentPage {
  items: MyEnrollment[];
  /** Nombre de formations correspondant aux filtres. */
  total: number;
  page: number;
  pageSize: number;
  /** Comptes sur l'ensemble des inscriptions, par état. */
  counts: { all: number; active: number; todo: number; done: number; certificates: number };
  /** Domaines présents parmi les inscriptions. */
  categories: { slug: string; name: string }[];
  /** La formation la plus récente en cours, à reprendre. */
  resume: MyEnrollment | null;
}

export interface FolderSummary {
  id: number;
  name: string;
  ownerName: string;
  /** Faux pour un dossier reçu par invitation. */
  owned: boolean;
  courseCount: number;
  /** Personnes ayant accepté l'invitation. */
  memberCount: number;
  /** Formations rangées dans le dossier. */
  courseIds: number[];
  /** Aperçu des premières formations. */
  covers: { category: string; level: Level }[];
  updatedAt: string;
}

export interface FolderList {
  owned: FolderSummary[];
  shared: FolderSummary[];
}

export type InvitationStatus = 'PENDING' | 'ACCEPTED' | 'EXPIRED';

export interface FolderInvitationItem {
  id: number;
  email: string;
  status: InvitationStatus;
  memberName: string | null;
  expiresAt: string;
}

export interface FolderDetail extends FolderSummary {
  courses: CourseCard[];
  /** Formations du dossier retirées du catalogue : elles ne sont pas montrées. */
  unavailableCount: number;
  /** Visible du seul propriétaire. */
  invitations: FolderInvitationItem[];
}

/** Réponse à une invitation créée : le lien n'est donné qu'à ce moment. */
export interface CreatedInvitation {
  folder: FolderDetail;
  link: string;
  /** Faux si aucun serveur d'e-mail n'est configuré, ou si l'envoi a échoué. */
  emailSent: boolean;
}

/** Ce que voit la personne qui ouvre le lien d'invitation. */
export interface InvitationPreview {
  folderName: string;
  ownerName: string;
  email: string;
  status: InvitationStatus;
  /** Renseigné quand le compte connecté est déjà membre. */
  folderId: number | null;
}

export interface LearnOutline {
  course: { id: number; slug: string; title: string; certificateEnabled: boolean };
  enrollmentId: number;
  modules: (Omit<ModuleOutline, 'lessons'> & {
    lessons: (LessonOutline & { completed: boolean })[];
  })[];
  state: EnrollmentState;
}

export interface QuizQuestion {
  id: number;
  prompt: string;
  choices: { id: number; label: string }[];
}

export interface LessonContent extends LessonOutline {
  content: string;
  videoUrl: string | null;
  completed: boolean;
  /** Questions sans les bonnes réponses. Vide hors quiz. */
  questions: QuizQuestion[];
  bestScore: number | null;
}

export interface QuizResult {
  score: number;
  passed: boolean;
  corrections: {
    questionId: number;
    correct: boolean;
    /** Renseignés seulement quand le quiz est réussi. */
    correctChoiceId: number | null;
    explanation: string | null;
  }[];
  state: EnrollmentState;
}

export interface Certificate {
  code: string;
  learnerName: string;
  courseTitle: string;
  courseSlug: string;
  instructorName: string;
  durationMinutes: number;
  completedAt: string;
}

export interface StudioCourseSummary extends CourseCard {
  price: PriceSummary;
  showPriceInLists: boolean;
  published: boolean;
  updatedAt: string;
  suspended: boolean;
  canReactivate: boolean;
  /** Renseigné pour une formation dans la corbeille. */
  deletedAt: string | null;
  canRestore: boolean;
}

export interface StudioCourse extends StudioCourseSummary {
  categoryId: number;
  description: string;
  language: string;
  outcomes: string[];
  skills: string[];
  prerequisites: string;
  deliverable: string;
  certificateEnabled: boolean;
  /** Tarif horaire du formateur, appliqué aux modules sans tarif propre. */
  defaultRateAr: number | null;
  modules: ModuleOutline[];
}

export interface StudioLesson extends LessonOutline {
  moduleId: number;
  courseId: number;
  content: string;
  videoUrl: string | null;
  questions: {
    prompt: string;
    explanation: string;
    choices: { label: string; isCorrect: boolean }[];
  }[];
}

export interface AdminUser extends User {
  createdAt: string;
  courseCount: number;
  enrollmentCount: number;
}

/** Une session de travail d'un formateur. */
export interface TimeEntry {
  id: number;
  courseTitle: string | null;
  note: string;
  startedAt: string;
  /** Null tant que le chronomètre tourne. */
  endedAt: string | null;
  seconds: number;
  /** Taux horaire figé au début de la session. */
  rateAr: number;
  amountAr: number;
  source: EntrySource;
}

export interface Timesheet {
  hourlyRateAr: number | null;
  running: TimeEntry | null;
  /** Sessions terminées qui ne figurent sur aucun relevé. */
  entries: TimeEntry[];
  totalSeconds: number;
  totalAr: number;
  /** Heure du serveur, pour que le chronomètre ne dépende pas de l'horloge du poste. */
  serverNow: string;
  courses: { id: number; title: string; level: Level }[];
}

export type StatementLine = Omit<TimeEntry, 'id' | 'endedAt'> & { endedAt: string };

export interface Statement {
  id: number;
  instructor: { id: number; name: string; email: string };
  status: StatementStatus;
  totalSeconds: number;
  totalAr: number;
  lines: StatementLine[];
  submittedAt: string;
  decidedAt: string | null;
  method: PaymentMethod | null;
  reference: string;
  rejectionReason: string;
  receivedAt: string | null;
}

/** Chronomètre d'étude d'un apprenant sur une formation. */
export interface StudyState {
  /** Début de la séance en cours, ou null. Identique pour l'apprenant et le formateur. */
  startedAt: string | null;
  /** Temps total étudié, séance en cours comprise, au moment `serverNow`. */
  totalSeconds: number;
  serverNow: string;
  /** Vrai si l'apprenant a mis sa séance en pause. */
  paused: boolean;
  /** Chapitre étudié, ou le dernier étudié. */
  moduleId: number | null;
  /** Temps passé par chapitre (identifiant → secondes) au moment `serverNow`. */
  chapters: Record<string, number>;
}

export interface NotificationItem {
  id: number;
  type: NotificationType;
  actorName: string;
  courseTitle: string;
  courseSlug: string;
  enrollmentId: number;
  /** Vrai si le destinataire est l'apprenant de cette inscription. */
  asLearner: boolean;
  /** Début de la séance en cours de l'apprenant, ou null si elle est terminée. */
  sessionStartedAt: string | null;
  read: boolean;
  createdAt: string;
}

export interface NotificationList {
  items: NotificationItem[];
  unread: number;
  serverNow: string;
}

export interface Learner {
  enrollmentId: number;
  learnerName: string;
  courseTitle: string;
  courseSlug: string;
  percent: number;
  sessionStartedAt: string | null;
  totalSeconds: number;
  lastSeenAt: string | null;
  /** Seul le formateur du cours peut appeler l'apprenant. */
  canCall: boolean;
}

export interface LearnerList {
  items: Learner[];
  serverNow: string;
}

export interface IceServer {
  urls: string;
  username?: string;
  credential?: string;
}

export interface CallInfo {
  enrollmentId: number;
  courseTitle: string;
  courseSlug: string;
  peerName: string;
  role: 'LEARNER' | 'INSTRUCTOR';
  iceServers: IceServer[];
}

export type CallRole = CallInfo['role'];

export interface CallParticipant {
  userId: number;
  name: string;
  role: CallRole;
  /** Peut faire défiler la page partagée et répondre au test. */
  control: boolean;
  /** A demandé la main au formateur. */
  requesting: boolean;
}

/** La salle de cours vue par l'une des personnes présentes. */
export interface RoomState {
  self: number;
  participants: CallParticipant[];
  /** Plusieurs apprenants : le formateur mène et accorde la main. */
  group: boolean;
  /** Apprenants à admettre ; renseigné pour le formateur seulement. */
  waiting: { userId: number; name: string }[];
}

/** Page partagée, avec son auteur et son rang : la plus récente l'emporte. */
export type SharedView = ViewState & { from: number; seq: number };
export type SharedCursor = CursorState & { from: number };
export type PermissionOutcome = 'granted' | 'refused' | 'revoked';

/** Résultat d'un test montré aux participants d'une visioconférence. */
export type SharedQuizResult = Omit<QuizResult, 'state'>;

/** Test d'une leçon vu par tous : les réponses cochées, puis leur correction. */
export interface QuizShare {
  lessonId: number;
  /** Identifiant de question → identifiant de la réponse choisie. */
  answers: Record<string, number>;
  /** Null tant que les réponses ne sont pas validées. */
  result: SharedQuizResult | null;
}

/** Programme vu en salle de cours, avec l'avancement de l'apprenant. */
export interface ClassroomOutline {
  modules: LearnOutline['modules'];
  completedAt: string | null;
  /** Donné à l'apprenant seulement, si la formation délivre un certificat. */
  certificateCode: string | null;
}

/** Leçon lue ensemble en visioconférence (sans les bonnes réponses). */
export interface ClassroomLesson extends LessonOutline {
  content: string;
  videoUrl: string | null;
  questions: QuizQuestion[];
}
