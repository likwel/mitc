/** Réponses de l'API. Les dates sont des chaînes ISO 8601. */
import type {
  EntrySource,
  LessonType,
  Level,
  MailStatus,
  ModulePaymentStatus,
  NotificationType,
  PaymentMethod,
  Role,
  StatementStatus,
  StepExit,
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
  /** Adresse de la photo de profil, ou null. */
  avatarUrl: string | null;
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
  instructorAvatarUrl: string | null;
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
  userAvatarUrl: string | null;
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
  /** Temps total figé au moment où la formation a été terminée, ou null avant la fin. */
  finalSeconds: number | null;
}

/**
 * Facturation d'une inscription : le temps réellement passé, module par module, au tarif du
 * module. Il peut dépasser ou non l'estimation, faite sur la durée prévue.
 */
export interface Billing {
  /** Durée prévue des leçons terminées : l'avancement. */
  doneMinutes: number;
  /** Durée prévue de la formation, et le prix estimé pour elle. */
  totalMinutes: number;
  totalAr: number | null;
  /** Temps facturé : figé quand la formation est terminée. */
  billedSeconds: number;
  /** Montant de ce temps ; null si un module travaillé n'a aucun tarif. */
  billedAr: number | null;
  /** Règlements enregistrés pour cette inscription. */
  paidAr: number;
  /** Impayé à ce jour : le facturé que les règlements ne couvrent pas, module par module. */
  lateAr: number | null;
  completed: boolean;
}

/** Prévu, facturé et réglé d'un module pour un apprenant. */
export interface ModuleBalance {
  moduleId: number;
  title: string;
  estimatedMinutes: number;
  /** Prix estimé ; null sans tarif. */
  priceAr: number | null;
  billedSeconds: number;
  billedAr: number | null;
  /** Règlements du module, plus sa part des règlements portant sur toute la formation. */
  paidAr: number;
  /** Ce qui peut encore être encaissé pour lui ; null quand rien ne le borne. */
  payableAr: number | null;
  /** Toutes ses leçons sont terminées : son écart avec l'estimation est définitif. */
  finished: boolean;
  status: ModulePaymentStatus;
}

export interface PaymentRecord {
  id: number;
  /** Null : toute la formation. */
  moduleTitle: string | null;
  amountAr: number;
  method: PaymentMethod;
  reference: string;
  /** Jour du règlement (« 2026-12-01 »). */
  paidOn: string;
  recordedBy: string;
  /** Renseigné quand l'enregistrement a été annulé : il ne compte plus. */
  cancelledAt: string | null;
}

/** Compte d'une inscription : ce qui est dû, réglé, et le détail par module. */
export interface PaymentAccount {
  learnerName: string;
  courseTitle: string;
  billing: Billing;
  modules: ModuleBalance[];
  /** Réglé au-delà de ce que les modules peuvent recevoir : trop-perçu. */
  creditAr: number;
  /** Ce qui peut encore être encaissé pour la formation ; null quand rien ne le borne. */
  payableAr: number | null;
  records: PaymentRecord[];
}

/** Vue d'ensemble des règlements, pour un formateur ou un administrateur. */
export interface PaymentDashboard {
  totals: {
    billedAr: number;
    paidAr: number;
    lateAr: number;
    /** Payé d'avance ou en trop, au-delà de ce qui est facturé. */
    advanceAr: number;
    lateCount: number;
    accountCount: number;
    /** Inscriptions dont un module travaillé n'a pas de tarif. */
    unpricedCount: number;
  };
  /** Les six derniers mois, du plus ancien au mois en cours (« 2026-12 »). */
  months: { month: string; amountAr: number; count: number }[];
  methods: { method: PaymentMethod; amountAr: number; count: number }[];
  accounts: {
    enrollmentId: number;
    userId: number;
    learnerName: string;
    avatarUrl: string | null;
    courseTitle: string;
    billing: Billing;
    lastPaidOn: string | null;
  }[];
  /** Les règlements les plus récents, annulés compris. */
  records: (PaymentRecord & {
    enrollmentId: number;
    learnerName: string;
    courseTitle: string;
  })[];
}

/** Prix d'une heure déduit du total estimatif. */
export interface EstimatedHourly {
  rateAr: number;
  /** Vrai quand les modules n'ont pas tous le même tarif : c'est alors une moyenne. */
  average: boolean;
}

export interface CourseDetail extends CourseCard {
  /** Sur la fiche, le total estimatif reste connu même quand le prix par heure est masqué. */
  price: PriceSummary;
  /** Faux : ni la fiche ni les listes ne donnent le prix par heure (réglage du créateur). */
  hourlyPriceShown: boolean;
  /** Affiché sous le total estimatif ; null quand ce total n'est pas défini. */
  estimatedHourly: EstimatedHourly | null;
  /** Pour un apprenant inscrit seulement. */
  billing: Billing | null;
  /** Temps écoulé sur la formation, pour un apprenant inscrit seulement. */
  studySeconds: number | null;
  description: string;
  language: string;
  outcomes: string[];
  skills: string[];
  prerequisites: string;
  deliverable: string;
  published: boolean;
  updatedAt: string;
  instructor: {
    id: number;
    name: string;
    headline: string;
    courseCount: number;
    avatarUrl: string | null;
  };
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
  /** Temps cumulé sur la formation, séance en cours comprise. */
  totalSeconds: number;
  billing: Billing;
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
  emailStatus: MailStatus;
  /** Le lien de l'e-mail pointe vers cet ordinateur : un autre appareil ne l'ouvrira pas. */
  localLink: boolean;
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

/** Fichier à télécharger pour suivre une formation. */
export interface CourseFile {
  /** Nom du fichier, aussi son adresse : /courses/<formation>/files/<nom>. */
  name: string;
  title: string;
  description: string;
}

export interface LearnOutline {
  course: { id: number; slug: string; title: string; certificateEnabled: boolean };
  /** Classeurs et autres fichiers de la formation, s'il y en a. */
  files: CourseFile[];
  enrollmentId: number;
  modules: (Omit<ModuleOutline, 'lessons'> & {
    lessons: (LessonOutline & { completed: boolean })[];
  })[];
  state: EnrollmentState;
  billing: Billing;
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

/** Une étape chronométrée : le temps passé sur une leçon avant d'en changer ou de sortir. */
export interface StudyStepItem {
  id: number;
  lessonTitle: string;
  startedAt: string;
  endedAt: string;
  seconds: number;
  /** Ce qui a clos l'étape, ou null tant qu'elle est en cours. */
  exit: StepExit | null;
}

/** Temps cumulé sur une leçon, toutes ses étapes réunies. */
export interface LessonTime {
  /** Null si la leçon a été supprimée depuis. */
  lessonId: number | null;
  title: string;
  moduleTitle: string | null;
  seconds: number;
}

/** Une durée modifiée par l'administration. */
export interface SessionCorrection {
  id: number;
  beforeSeconds: number;
  afterSeconds: number;
  reason: string;
  authorName: string | null;
  createdAt: string;
}

/** Une séance : du début du suivi à la pause ou au départ. */
export interface TimedSession {
  id: number;
  startedAt: string;
  endedAt: string;
  seconds: number;
  /** L'apprenant a été dans la visio pendant la séance (connu depuis la mise à jour). */
  inCall: boolean;
  running: boolean;
  /** Séance ajoutée par un administrateur : la dernière entrée de « corrections » la décrit. */
  manual: boolean;
  /** De la plus récente à la plus ancienne. */
  corrections: SessionCorrection[];
}

/** Le temps d'une inscription : total, final, détail par leçon et journal des étapes. */
export interface StudyTiming {
  /** Leçons de la formation, dans l'ordre du programme. */
  program: { lessonId: number; title: string; moduleTitle: string }[];
  totalSeconds: number;
  finalSeconds: number | null;
  completedAt: string | null;
  lessons: LessonTime[];
  /** Temps compté dans le total mais rattaché à aucune leçon (suivi antérieur). */
  otherSeconds: number;
  /** Étapes les plus récentes d'abord. */
  steps: StudyStepItem[];
  stepCount: number;
  /** Séances les plus récentes d'abord. */
  sessions: TimedSession[];
  sessionCount: number;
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
  userId: number;
  learnerName: string;
  avatarUrl: string | null;
  courseTitle: string;
  courseSlug: string;
  percent: number;
  sessionStartedAt: string | null;
  totalSeconds: number;
  /** Temps total figé à la fin de la formation, ou null si elle n'est pas terminée. */
  finalSeconds: number | null;
  billing: Billing;
  lastSeenAt: string | null;
  /** Seul le formateur du cours peut appeler l'apprenant. */
  canCall: boolean;
}

export interface LearnerList {
  items: Learner[];
  serverNow: string;
}

export interface IceServer {
  urls: string | string[];
  username?: string;
  credential?: string;
}

export interface CallInfo {
  enrollmentId: number;
  courseId: number;
  courseTitle: string;
  courseSlug: string;
  peerId: number;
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
  avatarUrl: string | null;
  /** Image visible (caméra ou écran partagé) et micro ouvert. */
  video: boolean;
  audio: boolean;
  /** Connexion coupée : sa place est gardée le temps qu'elle revienne. */
  away: boolean;
  /** A levé la main. */
  requesting: boolean;
  /** Leçon que la personne propose d'ouvrir, si sa demande en désigne une. */
  wants: { lessonId: number; title: string } | null;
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

/** Message de la discussion en direct : relayé aux personnes présentes, jamais enregistré. */
export interface ChatMessage {
  /** Rang du message : croissant et jamais réutilisé. */
  id: number;
  from: number;
  name: string;
  role: CallRole;
  text: string;
  sentAt: string;
}

/**
 * Page partagée, avec son auteur et son rang : la plus récente l'emporte. L'auteur 0 désigne la
 * salle elle-même, qui ouvre la leçon proposée quand le formateur accepte une main levée.
 */
export type SharedView = ViewState & { from: number; seq: number };
export type SharedCursor = CursorState & { from: number };
/** « seen » : à deux, le formateur a pris note de la main levée. */
export type PermissionOutcome = 'granted' | 'refused' | 'revoked' | 'seen';

export interface CourseNote {
  content: string;
  updatedAt: string | null;
}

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
  /** Temps facturé et montant dû par l'apprenant de cette salle. */
  billing: Billing;
}

/** Leçon lue ensemble en visioconférence (sans les bonnes réponses). */
export interface ClassroomLesson extends LessonOutline {
  content: string;
  videoUrl: string | null;
  questions: QuizQuestion[];
}

/** Dernier endroit travaillé en salle de cours ; null avant la première fois. */
export interface WorkPosition {
  position: { lessonId: number; ratio: number } | null;
}

/** Quelqu'un écrit dans la discussion, ou a cessé. */
export interface TypingNotice {
  from: number;
  name: string;
  typing: boolean;
}

/** Une formation montrée sur le profil d'une personne. */
export interface ProfileCourse {
  slug: string;
  title: string;
  level: Level;
  category: { slug: string; name: string };
  lessonCount: number;
  durationMinutes: number;
  /** Elle l'enseigne, ou la suit. */
  relation: 'teaches' | 'follows';
  /** Avancement dans une formation suivie, pour elle-même, son formateur et les administrateurs. */
  percent: number | null;
}

/** Ce qu'on peut voir d'une personne : jamais son adresse e-mail. */
export interface PublicProfile {
  id: number;
  name: string;
  headline: string;
  role: Role;
  avatarUrl: string | null;
  memberSince: string;
  courses: ProfileCourse[];
}
