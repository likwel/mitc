import type { DomainEssentials } from '../format.js';

export const engineerEssentials: DomainEssentials = {
  BEGINNER: [
    `# Métiers et architectures
Data engineer / analyst / scientist :: Acheminer / analyser / modéliser
Base opérationnelle (OLTP) :: Transactions de l'activité
Entrepôt (OLAP) :: Données historisées pour l'analyse
Data lake :: Fichiers bruts à faible coût
Lots / flux :: Traitement périodique / au fil de l'eau
# Linux
pwd, ls, cd :: Se repérer
mkdir, cp, mv, rm :: Gérer les fichiers
cat, head, tail, less :: Lire
grep, wc, sort, uniq, cut :: Filtrer et compter
Tube et redirection :: | enchaîne, > écrit, >> ajoute
chmod, chown :: Droits
ssh, scp :: Se connecter et transférer
cron :: Planifier
# SQL de rappel
SELECT, WHERE, GROUP BY, JOIN :: Interroger
CREATE TABLE, INSERT :: Structurer et charger`,
    `# Syntaxe
Variables et types :: int, float, str, bool, None
Collections :: list, dict, set, tuple
Conditions et boucles :: if, for, while
Fonctions :: def, paramètres, return
Exceptions :: try, except, finally
Modules :: import ; pip install
# Fichiers
with open(...) :: Fermeture automatique
csv et json :: Bibliothèques standard
pathlib :: Manipuler les chemins
# pandas
DataFrame :: read_csv, head, info
Sélection et filtre :: loc, conditions
Nettoyage :: dropna, fillna, drop_duplicates, astype
Agrégation et jointure :: groupby, merge
Export :: to_csv, to_parquet, to_sql
# API
requests.get :: params, headers, timeout
Réponse :: status_code, json(), raise_for_status()
Pagination :: Boucler sur les pages
Secrets :: Variables d'environnement`,
    `# ETL / ELT
Extraire, transformer, charger :: Ordre classique
ELT :: Charger puis transformer dans l'entrepôt
Zone de transit :: Données avant contrôle
# Talend
Studio et jobs :: Conception visuelle
Métadonnées :: Connexions et schémas réutilisables
tDBInput / tDBOutput :: Lire et écrire en base
tMap :: Jointures, expressions, rejets
tAggregateRow, tSortRow, tFilterRow :: Transformer
Contextes :: Paramètres par environnement
# Chargement
Insertion / mise à jour :: Selon la clé
Incrémental :: Seulement le nouveau
Erreurs :: tLogCatcher et reprise`,
    `# Concepts
DAG :: Graphe de tâches sans cycle
Tâche et opérateur :: Unité de travail
Dépendances :: extraire >> charger
Planification :: schedule, start_date, catchup
Exécution :: Une par période
# Composants
Scheduler :: Déclenche les tâches
Executor et workers :: Exécutent
Interface web :: Graphe, journaux, relances
# Écrire
Décorateurs :: @dag et @task
BashOperator :: Lancer une commande
Connexions et variables :: Configuration centralisée
XCom :: Petites valeurs entre tâches
# Superviser
Reprises :: retries et retry_delay
Alertes :: En cas d'échec
Journaux :: Par tâche et tentative`,
    `# Modéliser
Fait :: Événement mesuré
Dimension :: Contexte descriptif
Étoile / flocon :: Dimensions simples / normalisées
Grain :: Sens d'une ligne
Clé de substitution :: Identifiant technique de dimension
Mesures :: Additives, semi-additives, non additives
Historisation :: Dimension à évolution lente (types 1 et 2)
# PostgreSQL
CREATE SCHEMA :: Séparer les zones
Types :: integer, numeric, text, date, timestamptz
Contraintes :: PRIMARY KEY, REFERENCES, CHECK
Index :: Sur les clés filtrées
Vue et vue matérialisée :: Requête nommée, résultat stocké
COPY :: Chargement rapide`,
    `# Cloud
IaaS, PaaS, SaaS :: Niveaux de service
AWS, Azure, GCP :: Principaux fournisseurs
Stockage objet :: S3, Blob Storage, Cloud Storage
Entrepôts :: Redshift, Synapse, BigQuery
Régions et accès :: Localisation et droits IAM
Facturation :: À l'usage ; fixer un budget
# Big Data
Les V :: Volume, vitesse, variété
Calcul distribué :: Répartir sur des nœuds
Spark :: Traitement parallèle en mémoire
Kafka :: Flux d'événements (producteurs, sujets, consommateurs)
Parquet :: Format en colonnes`,
    `# Pipeline
Sources :: Fichiers, API, bases
Étapes :: Collecte, contrôle, transformation, chargement, restitution
Rejouable :: Même résultat à chaque exécution
Journalisation :: Volumes et durées
# Livrer
Schéma :: Flux de données
Guide :: Lancer, surveiller, dépanner
Git :: Code versionné sans secrets`,
  ],
  INTERMEDIATE: [
    `# Organisation
Modules et paquets :: Découper le code
pyproject / requirements :: Dépendances figées
Configuration :: Variables d'environnement
# Robustesse
logging :: Niveaux debug, info, warning, error
Exceptions dédiées :: Distinguer les causes
Reprises :: Temporisation croissante
Typage :: Annotations et vérification
# Données
Générateurs :: Traiter par morceaux
chunksize :: Lire de gros fichiers
Connexions :: Gestionnaires de contexte
# Tests
pytest :: Fonctions test_, assert
Fixtures :: Données de test`,
    `# Concepts
Image, conteneur, registre :: Modèle, exécution, stockage
Dockerfile :: FROM, WORKDIR, COPY, RUN, CMD
Couches :: Mises en cache
# Commandes
build, run, ps, logs, exec :: Cycle courant
-p, -e, -v :: Ports, variables, volumes
stop, rm, prune :: Nettoyer
# Compose
services, volumes, networks :: Décrire l'ensemble
depends_on et healthcheck :: Ordre de démarrage
up -d / down :: Lancer et arrêter
# Bonnes pratiques
Image légère :: Version précise
Non root :: Sécurité
Secrets :: Jamais dans l'image`,
    `# Opérateurs
PythonOperator, BashOperator :: Tâches courantes
Capteurs :: Attendre un fichier ou un événement
Fournisseurs :: Connecteurs externes
# Fiabilité
Idempotence :: Rejouable sans doublon
Période logique :: data_interval_start
catchup et backfill :: Rattraper
retries et timeout :: Borner
Pools et concurrence :: Protéger les ressources
# Structurer
TaskGroup :: Regrouper
Branchement :: Choisir un chemin
Jeux de données :: Déclencher par disponibilité
# Exploiter
Alertes et SLA :: Prévenir
Tests de DAG :: Chargement sans erreur`,
    `# Projet
models :: Requêtes SELECT
sources et ref :: Dépendances déclarées
dbt run / test / build :: Exécuter et vérifier
profiles :: Connexions par environnement
# Matérialisations
view, table, incremental, ephemeral :: Selon le volume
unique_key :: Mise à jour incrémentale
snapshots :: Historiser les changements
# Qualité
Tests :: unique, not_null, relationships, accepted_values
Tests personnalisés :: Requêtes qui doivent être vides
# Réutiliser
Jinja et macros :: Factoriser
seeds :: Petits référentiels
docs generate :: Documentation et lignage`,
    `# Dimensions
Complétude, unicité, validité :: Présent, sans doublon, conforme
Cohérence, exactitude, fraîcheur :: Concordant, juste, à jour
# Contrôler
Règles à l'entrée :: Rejeter tôt
Rapprochement :: Comparer les totaux
Seuils :: Avertir ou bloquer
Quarantaine :: Isoler les lignes douteuses
# Contrats
Schéma :: Noms et types
Évolution :: Compatible ou annoncée
Outils :: Tests dbt, Great Expectations`,
    `# Réalisation
Orchestration :: DAG paramétré
Transformation :: Modèles testés
Conteneurs :: Environnement reproductible
# Preuves
Reprise :: Panne simulée
Idempotence :: Double exécution comparée
Documentation :: Schéma et guide
Tests de qualité :: Bloquants avant publication`,
  ],
  ADVANCED: [
    `# Architecture
Driver, executors :: Coordination et calcul
Partitions :: Unités de parallélisme
Transformations / actions :: Paresseuses / déclenchantes
Étroite / large :: Sans ou avec shuffle
# API
select, filter, withColumn :: Transformer
groupBy, agg, join :: Agréger et joindre
Fonctions SQL :: pyspark.sql.functions
Spark SQL :: Vues temporaires
# Optimiser
Catalyst et AQE :: Optimisation du plan
explain :: Lire le plan
Broadcast join :: Petite table diffusée
cache / persist :: Réutiliser
repartition / coalesce :: Ajuster les partitions
Déséquilibre :: Clé trop fréquente à répartir`,
    `# Concepts
Broker et cluster :: Serveurs Kafka
Topic et partition :: Flux découpé
Offset :: Position de lecture
Réplication :: Leader et suiveurs
Rétention et compaction :: Durée ou dernière valeur par clé
# Produire
Clé :: Détermine la partition
acks=all :: Confirmation des répliques
Producteur idempotent :: Pas de doublon à la reprise
# Consommer
Groupe :: Partage des partitions
Rééquilibrage :: Redistribution
Validation d'offset :: Après traitement
Garanties :: Au plus, au moins, exactement une fois
# Autour
Schema Registry :: Compatibilité des messages
Kafka Connect :: Sources et destinations`,
    `# Temps
Événement / traitement :: Moment réel / moment lu
Filigrane :: Retard accepté
# Fenêtres
Fixe, glissante, session :: Trois découpages
# État
Agrégations à état :: Mémoire à borner
Points de reprise :: Redémarrer sans perte
# Sorties
Modes :: Ajout, mise à jour, complet
Idempotence :: Écritures répétables
Déclencheurs :: Micro-lots
# Surveiller
Retard (lag) :: Indicateur clé
Contre-pression :: Débit entrant supérieur au traitement`,
    `# Formats
Parquet :: Colonnes, compression, statistiques
Delta, Iceberg, Hudi :: Tables transactionnelles
# Fonctions
ACID :: Écritures fiables
MERGE :: Insérer ou mettre à jour
Voyage dans le temps :: Lire une ancienne version
Évolution de schéma :: Contrôlée
# Organisation
Bronze, argent, or :: Brut, nettoyé, métier
Partitionnement :: Selon les filtres
Compaction :: Regrouper les petits fichiers
Nettoyage :: Supprimer les anciennes versions`,
    `# Services
Calcul, stockage, réseau :: Briques de base
Géré ou autonome :: Effort d'exploitation
# Terraform
provider, resource, variable, output :: Éléments
init, plan, apply, destroy :: Cycle
État (state) :: Distant et verrouillé
Modules :: Réutiliser
# Sécurité
IAM :: Rôles et moindre privilège
Chiffrement :: Au repos et en transit
Secrets :: Coffre dédié
# Coûts
Étiquettes et budgets :: Suivre
Arrêt et cycle de vie :: Éviter le gaspillage`,
    `# Chaîne
Production, transport, traitement, stockage :: Étapes
Latence de bout en bout :: Objectif chiffré
# Fiabilité
Rejeu :: Depuis les offsets
Rapprochement :: Aucun événement perdu
# Livrer
Infrastructure en code :: Reproductible
Tableau de bord :: Retard et erreurs
Test de charge :: Vérifier le débit attendu`,
  ],
  EXPERT: [
    `# Modèles
Entrepôt, lake, lakehouse :: Trois approches
Lambda / Kappa :: Lots et flux / tout en flux
Data mesh :: Domaines responsables de produits de données
Data fabric :: Intégration pilotée par les métadonnées
# Critères
Latence, volume, variété :: Besoins
Compétences et coût :: Contraintes
Réversibilité :: Éviter l'enfermement`,
    `# Observabilité
Piliers :: Fraîcheur, volume, schéma, distribution, lignage
Détection d'anomalies :: Seuils et tendances
# Objectifs
SLI et SLO de données :: Par jeu critique
Incidents :: Gravité, communication, analyse
# Reprise
RPO / RTO :: Perte acceptable / délai de rétablissement
Sauvegardes et rejeu :: Testés
Pipelines idempotents :: Condition de la reprise`,
    `# Connaître
Catalogue :: Description et propriétaires
Lignage :: Origine et impact
Glossaire :: Vocabulaire métier
# Protéger
Classification :: Niveaux de sensibilité
Accès par rôle ou attribut :: RBAC et ABAC
Masquage et tokenisation :: Cacher les valeurs
Audit :: Qui a lu quoi
# Cycle de vie
Conservation et suppression :: Selon les règles`,
    `# Performance
Partitionnement et tri :: Lire moins
Statistiques et compaction :: Aider le moteur
Matérialisations :: Précalculer ce qui est relu
# Coûts
FinOps :: Responsabilité partagée
Dimensionnement et auto-extinction :: Ajuster
Niveaux de stockage :: Chaud, tiède, froid
Attribution :: Par équipe et usage`,
    `# Stratégies
Par étapes :: Domaine après domaine
Étrangleur :: Remplacer progressivement
Double écriture :: Comparer
# Sécuriser
Inventaire :: Sources, usages, dépendances
Critères de bascule :: Mesurables
Retour arrière :: Possible jusqu'à validation
Communication :: Prévenir les consommateurs à chaque étape`,
    `# Dossier
Besoins chiffrés :: Volumes, latences, utilisateurs
Architecture cible :: Schéma et choix justifiés
Exploitation :: SLO et rôles
Coûts et risques :: Estimés
Migration :: Jalons
Soutenance :: Défendre les compromis
Sécurité et gouvernance :: Accès, lignage et conformité`,
  ],
};
