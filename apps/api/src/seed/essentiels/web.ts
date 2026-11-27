import type { DomainEssentials } from '../format.js';

export const webEssentials: DomainEssentials = {
  BEGINNER: [
    `# Le web
Client / serveur :: Le navigateur demande, le serveur répond
URL :: Protocole, domaine, chemin, paramètres
HTTP / HTTPS :: Protocole d'échange ; HTTPS est chiffré
Codes :: 200 réussi, 301 redirection, 404 introuvable, 500 erreur serveur
Outils du navigateur :: F12 pour inspecter le HTML, le CSS et le réseau
# HTML
Structure :: <!doctype html>, <html lang>, <head>, <body>
Titres et texte :: <h1> à <h6>, <p>, <strong>, <em>
Listes :: <ul>, <ol>, <li>
Liens et images :: <a href>, <img src alt>
Sémantique :: <header>, <nav>, <main>, <section>, <article>, <footer>
Tableaux :: <table>, <thead>, <tr>, <th>, <td>
Formulaires :: <form>, <label for>, <input type>, <select>, <textarea>, <button>
Validation :: required, type="email", min, max, pattern
# CSS
Sélecteurs :: balise, .classe, #id, descendant, :hover
Cascade et spécificité :: La règle la plus précise l'emporte
Modèle de boîte :: content, padding, border, margin ; box-sizing: border-box
Unités :: px, %, em, rem, vw, vh
Texte et couleurs :: font-family, font-size, color, background
Position :: static, relative, absolute, fixed, sticky
Flexbox :: display: flex, justify-content, align-items, gap
Grid :: grid-template-columns, repeat, fr`,
    `# Responsive
meta viewport :: width=device-width, initial-scale=1
Mobile first :: Styles de base puis @media (min-width: …)
Images fluides :: max-width: 100%
Unités relatives :: rem et % plutôt que des largeurs fixes
# Grille Bootstrap
Conteneur :: .container ou .container-fluid
Ligne et colonnes :: .row puis .col-12 .col-md-6 .col-lg-4
Points de rupture :: sm 576, md 768, lg 992, xl 1200, xxl 1400 px
Gouttières :: .g-3
# Utilitaires
Espacements :: .m-3, .mt-2, .p-4
Affichage :: .d-none, .d-md-block, .d-flex
Alignement :: .text-center, .justify-content-between
# Composants
Boutons :: .btn .btn-primary
Barre de navigation :: .navbar, repliable sur mobile
Cartes, alertes, modales :: Composants prêts à l'emploi
Formulaires :: .form-control, .form-label
# Maquette
Zoning :: Placer les blocs avant le style
Tests :: Mode appareil des outils du navigateur`,
    `# Langage
const / let :: Constante / variable ; éviter var
Types :: string, number, boolean, null, undefined, object
Comparaison :: === sans conversion implicite
Conditions :: if, else, switch, opérateur ternaire
Boucles :: for, for…of, while
Fonctions :: function et fonctions fléchées (a) => a * 2
Tableaux :: push, map, filter, find, reduce, forEach
Objets :: Propriétés, déstructuration, copie avec ...
Chaînes :: Modèles entre accents graves, includes, split
# DOM
Sélectionner :: querySelector, querySelectorAll
Modifier :: textContent, classList, setAttribute
Créer :: createElement, append, remove
Événements :: addEventListener, click, input, submit
preventDefault :: Empêche le rechargement d'un formulaire
# Asynchrone
Promesse :: Résultat disponible plus tard
async / await :: Écrire l'asynchrone lisiblement
fetch :: Requête HTTP ; vérifier response.ok
try / catch :: Gérer les erreurs
JSON :: JSON.parse et JSON.stringify
# Déboguer
console.log et points d'arrêt :: Onglets Console et Sources`,
    `# Node.js
Rôle :: Exécuter JavaScript côté serveur
npm :: npm init, npm install, scripts de package.json
Modules :: require ou import
Variables d'environnement :: process.env
# Express
Application :: const app = express()
Routes :: app.get, app.post, app.put, app.delete
Paramètres :: req.params, req.query, req.body
Réponses :: res.json, res.status(201), res.sendStatus(204)
Middleware :: Fonction exécutée avant la route ; express.json()
Erreurs :: Gestionnaire à quatre paramètres
# API REST
Ressources :: /produits, /produits/:id
Verbes :: GET, POST, PUT/PATCH, DELETE
Codes :: 200, 201, 204, 400, 401, 403, 404, 500
Validation :: Contrôler toute donnée reçue
CORS :: Autorise des origines précises
# Tester
Postman :: Méthode, en-têtes, corps, collections`,
    `# Concepts
Table, ligne, colonne :: Structure relationnelle
Types :: INT, VARCHAR, DECIMAL, DATE, DATETIME, BOOLEAN
Clé primaire :: Identifiant unique, souvent auto-incrémenté
Clé étrangère :: Lien entre tables
Contraintes :: NOT NULL, UNIQUE, DEFAULT
# SQL
CREATE TABLE :: Créer la structure
SELECT :: Lire, avec WHERE, ORDER BY, LIMIT
INSERT :: Ajouter des lignes
UPDATE :: Modifier, toujours avec WHERE
DELETE :: Supprimer, toujours avec WHERE
JOIN :: Combiner des tables
# Relier à l'API
Pilote :: mysql2 avec un pool de connexions
Requêtes paramétrées :: Marqueurs ? contre l'injection SQL
Secrets :: Identifiants dans .env
Sauvegarde :: mysqldump`,
    `# Git
git init / clone :: Créer ou copier un dépôt
status, add, commit :: Voir, préparer, enregistrer
log, diff :: Consulter l'historique et les changements
branch, switch, merge :: Travailler en parallèle
push, pull :: Synchroniser avec GitHub
.gitignore :: Exclure .env et node_modules
Conflit :: Choisir les lignes puis commiter
Pull request :: Faire relire avant de fusionner
# Déployer
Hébergement statique :: Pour le front
Service Node :: Pour l'API
Base hébergée :: Chaîne de connexion en variable
HTTPS et domaine :: Fournis ou configurés
Journaux :: Premier réflexe en cas d'erreur
# Mini-projet
README :: Installer et lancer le projet
Liste de contrôle :: Fonctions, erreurs, mobile, secrets`,
  ],
  INTERMEDIATE: [
    `# Types
Primitifs :: string, number, boolean, null, undefined
Tableaux et tuples :: number[], [string, number]
interface / type :: Décrire des formes
Optionnel et lecture seule :: propriété?: , readonly
Union et littéraux :: 'brouillon' | 'publié'
unknown / never :: Valeur à vérifier / cas impossible
# Raisonner
Rétrécissement :: typeof, in, instanceof, champ discriminant
Gardes de type :: function estX(v): v is X
as const :: Fige des valeurs littérales
# Génériques
<T> :: Type paramétré
Contraintes :: <T extends { id: number }>
Types utilitaires :: Partial, Pick, Omit, Record, ReturnType
# Projet
tsconfig :: strict activé
tsc --noEmit :: Vérifier sans produire
Déclarations :: Paquets @types`,
    `# Composants
JSX :: Balisage dans le JavaScript, expressions entre accolades
Props :: Données reçues, en lecture seule
Composition :: Utiliser children
Listes :: map avec une key stable
Conditions :: && et ternaire
# Hooks
useState :: État local ; mise à jour par fonction si dépendante
useEffect :: Synchroniser, avec nettoyage
useRef :: Valeur ou élément persistant sans rendu
useMemo / useCallback :: Mémoriser quand c'est mesuré utile
useContext :: Partager sans passer les props
Hooks personnalisés :: Réutiliser une logique
Règles :: Appeler les hooks au premier niveau
# Applications
Formulaires contrôlés :: value et onChange
Routage :: Routes, paramètres, navigation
Données :: Bibliothèque de requêtes, états chargement et erreur
Accessibilité :: Éléments natifs, libellés, focus`,
    `# Architecture
Routes / services / accès aux données :: Responsabilités séparées
Configuration :: Validée au démarrage
# Contrat
Ressources et pagination :: ?page=2&taille=20
Format d'erreur :: Code, message, champs
Versionnement :: Ne pas casser les clients
OpenAPI :: Décrire et documenter
# Robustesse
Validation par schéma :: Corps, paramètres, requête
Gestion centralisée des erreurs :: Sans fuite de détails
Idempotence :: Répéter sans double effet
Délais et limites :: Taille des corps, limitation de débit
Journalisation :: Identifiant de requête`,
    `# Authentification
Hachage :: bcrypt ou argon2, jamais en clair
Session par cookie :: HttpOnly, Secure, SameSite
Jeton JWT :: Signé, durée courte, non chiffré
Réinitialisation :: Lien unique à durée limitée
# Autorisation
Rôles :: Vérifiés côté serveur
Propriété :: Contrôler l'accès à chaque ressource
Moindre privilège :: Droits minimaux
# Attaques
Injection :: Requêtes paramétrées
XSS :: Échapper, politique CSP
CSRF :: SameSite et vérification d'origine
Force brute :: Limitation de débit
Fuite d'information :: Messages neutres
# Hygiène
Secrets :: Hors du dépôt
Dépendances :: npm audit`,
    `# Schéma
model :: Table décrite
@id, @unique, @default :: Contraintes
Relations :: 1-n et n-n
enum :: Valeurs fixes
@@index :: Accélérer les recherches
# Client
findUnique, findMany :: Lire avec where, orderBy, take, skip
include / select :: Choisir les relations et champs
create, update, upsert, delete :: Écrire
$transaction :: Tout ou rien
# Évolution
migrate dev :: Créer une migration
migrate deploy :: Appliquer en production
Problème N+1 :: Charger en une requête`,
    `# Stratégie
Pyramide :: Beaucoup d'unitaires, quelques parcours complets
Préparer, agir, vérifier :: Structure d'un test
# Outils
Vitest :: describe, it, expect
Testing Library :: Interroger par rôle et texte
Supertest :: Appeler l'API
Doublures :: Simuler l'externe, pas le code testé
# Qualité
Isolation :: Données réinitialisées
Cas d'erreur :: Refus et entrées invalides
Couverture :: Un indice, pas un but
CI :: Tests à chaque proposition`,
  ],
  ADVANCED: [
    `# Mesurer
LCP, INP, CLS :: Affichage, réactivité, stabilité
Lighthouse et données réelles :: Laboratoire et terrain
# Charger moins
Découpage du code :: lazy et import dynamique
Élagage :: Supprimer le code mort
Compression :: Brotli ou gzip
Images :: WebP/AVIF, srcset, lazy
Polices :: Sous-ensembles, font-display
# Rendre mieux
Rendu serveur et statique :: Contenu visible tôt
Virtualisation :: Longues listes
Mémorisation :: Après profilage
# Mettre en cache
Cache-Control :: Durée et revalidation
Empreinte de fichier :: Cache long sans péremption
CDN :: Servir au plus près`,
    `# Profiler
Mesures :: Latence médiane et 95e centile
EXPLAIN ANALYZE :: Plans de requêtes
# Base
Index composés :: L'ordre des colonnes compte
Index partiels et couvrants :: Cibler les requêtes fréquentes
N+1 :: Joindre ou charger par lot
Pagination par curseur :: Stable sur de gros volumes
Pool de connexions :: Réutiliser
# Cache
Cache-aside :: Lire le cache puis la base
TTL et invalidation :: Éviter les données périmées
Ruée vers le cache :: Verrou ou rafraîchissement anticipé
# Asynchrone
Files de tâches :: Traiter hors requête
Reprises et file d'échecs :: Ne rien perdre`,
    `# Playwright
Localisateurs :: getByRole, getByLabel, getByText
Attentes automatiques :: expect(...).toBeVisible()
Fixtures :: Préparer le contexte
Traces et captures :: Diagnostiquer
Parallélisme :: Tests indépendants
# Stratégie
Parcours critiques :: Inscription, achat, connexion
Données :: Créées par le test
Instabilité :: Supprimer les pauses fixes
API et visuel :: Compléments utiles
# Intégration
En CI :: Navigateurs sans interface
Rapports :: Conserver les traces d'échec`,
    `# Docker
Dockerfile multi-étapes :: Image finale légère
Cache des couches :: Copier les dépendances avant le code
Utilisateur non root :: Réduire les risques
.dockerignore :: Alléger le contexte
HEALTHCHECK :: Vérifier l'état
# CI/CD
Étapes :: Installer, vérifier, tester, construire, déployer
Artefact unique :: Promu entre environnements
Secrets :: Gérés par la plateforme
# Déployer
Progressif, bleu-vert, canari :: Limiter l'impact
Migrations :: Compatibles avec l'ancienne version
Retour arrière :: Procédure testée`,
    `# Observer
Journaux, métriques, traces :: Trois sources complémentaires
Signaux d'or :: Latence, trafic, erreurs, saturation
Corrélation :: Identifiant propagé
Alertes :: Basées sur l'impact utilisateur
# Sécuriser
HTTPS et en-têtes :: HSTS, CSP
Secrets :: Rotation
Dépendances et images :: Analyse régulière
Sauvegardes :: Chiffrées et restaurées en test
Journaux d'audit :: Actions sensibles`,
    `# Avant
Liste de contrôle :: Tests, sauvegarde, secrets, supervision
Plan de retour :: Écrit
# Pendant
Pipeline :: Aucun geste manuel non tracé
Vérification :: Santé et parcours clés
# Après
Surveillance renforcée :: Premières heures
Bilan :: Améliorations notées
Point de santé :: Vérifié par la supervision
Documentation :: Procédures de déploiement et de reprise`,
  ],
  EXPERT: [
    `# Styles
Monolithe modulaire :: Frontières internes, un déploiement
Microservices :: Déploiements indépendants
Hexagonale :: Domaine isolé des détails techniques
Événementielle :: Réagir à des faits
# Découper
Domaine métier :: Contextes délimités
Couplage et cohésion :: Peu de liens, forte unité
Données :: Chaque service possède les siennes
# Arbitrer
Attributs de qualité :: Performance, disponibilité, évolutivité, coût
Compromis :: Les écrire`,
    `# Synchrone
REST, gRPC :: Appel et réponse
Contrats :: Compatibilité ascendante
# Asynchrone
Files et journaux :: Découplage
Au moins une fois :: Doublons possibles
Idempotence :: Clé de déduplication
Outbox :: Écriture et publication atomiques
Saga :: Transaction répartie avec compensations
# Cohérence
CAP :: En cas de partition, cohérence ou disponibilité
À terme :: Les copies convergent
CQRS :: Lecture et écriture séparées`,
    `# Dimensionner
Horizontal / vertical :: Plus de machines / machines plus fortes
Sans état :: Faciliter la réplication
Réplicas et partitionnement :: Répartir lectures et données
Équilibrage :: Répartir le trafic
# Résister
Délais, reprises, temporisation :: Avec variation aléatoire
Disjoncteur et cloisonnement :: Contenir les pannes
Contre-pression :: Refuser plutôt que s'effondrer
Dégradation maîtrisée :: Garder l'essentiel
# Éprouver
Tests de charge :: Montée, endurance, pic
Chaos :: Pannes provoquées`,
    `# Objectifs
SLI, SLO, SLA :: Mesure, cible, engagement
Budget d'erreur :: Marge autorisée
# Incidents
Astreinte :: Rôles clairs
Gestion :: Atténuer d'abord, comprendre ensuite
Analyse sans blâme :: Actions suivies
# Capacité
Prévision :: Anticiper la croissance
Coûts :: Suivis par service`,
    `# Décider
ADR :: Contexte, options, décision, conséquences
RFC :: Recueillir les avis
# Entretenir
Dette :: Registre et priorité
Normes :: Peu, claires, automatisées
# Partager
Modèle C4 :: Contexte, conteneurs, composants, code
Revue :: Tôt et sur les risques
Standards automatisés :: Contrôles en intégration continue`,
    `# Dossier
Exigences :: Fonctionnelles et non fonctionnelles chiffrées
Options :: Comparées sur des critères
Diagrammes :: Contexte et conteneurs
Risques et coûts :: Estimés
Trajectoire :: Étapes réversibles
Soutenance :: Défendre les compromis
Objectifs de service :: Disponibilité et latence attendues`,
  ],
};
