import type { DomainEssentials } from '../format.js';

export const analystEssentials: DomainEssentials = {
  BEGINNER: [
    `# Bases du classeur
Cellule, plage, feuille :: Une cellule se repère par colonne et ligne (B3) ; une plage va de B2 à B20 (B2:B20)
Référence relative :: A1 s'ajuste quand on recopie la formule
Référence absolue :: $A$1 reste fixe ; A$1 fixe la ligne, $A1 fixe la colonne (touche F4)
Tableau structuré :: Ctrl+T crée un tableau qui s'étend seul et nomme les colonnes
Formats :: Nombre, monétaire, pourcentage, date : le format change l'affichage, pas la valeur
# Calculs essentiels
SOMME / MOYENNE :: Additionner ou faire la moyenne d'une plage : =SOMME(B2:B20), =MOYENNE(B2:B20)
MIN / MAX / MEDIANE :: Plus petite, plus grande et valeur centrale d'une plage
NB / NBVAL :: Compte les nombres / les cellules non vides
ARRONDI :: =ARRONDI(A1; 2) arrondit à deux décimales
# Conditions
SI :: =SI(C2>=10; "Admis"; "Ajourné")
ET / OU :: Combinent plusieurs conditions dans un SI
NB.SI.ENS / SOMME.SI.ENS :: Comptent ou additionnent selon plusieurs critères
MOYENNE.SI.ENS :: Moyenne selon des critères
SIERREUR :: =SIERREUR(A1/B1; 0) remplace une erreur par une valeur
# Rechercher
RECHERCHEX :: =RECHERCHEX(clé; colonne_clés; colonne_résultats; "Inconnu")
RECHERCHEV :: Cherche dans la première colonne ; terminer par FAUX pour une correspondance exacte
INDEX + EQUIV :: Recherche souple dans les deux sens
# Texte et dates
GAUCHE / DROITE / STXT :: Extraient une partie d'un texte
SUPPRESPACE / MAJUSCULE / NOMPROPRE :: Nettoient les espaces et la casse
CONCAT et & :: Assemblent des textes
AUJOURDHUI / ANNEE / MOIS :: Travaillent sur les dates
# Explorer les données
Tri et filtre :: Onglet Données ; trier toutes les colonnes ensemble
Supprimer les doublons :: Travailler sur une copie des données
Validation des données :: Liste déroulante et limites pour éviter les saisies erronées
Mise en forme conditionnelle :: Colore automatiquement les valeurs remarquables
Figer les volets :: Garde les en-têtes visibles pendant le défilement
# Résumer et montrer
Tableau croisé dynamique :: Insertion ; champs en Lignes, Colonnes, Valeurs et Filtres ; Actualiser après modification
Segments :: Boutons de filtre liés au tableau croisé
Graphiques :: Barres pour comparer, courbe pour le temps, secteurs avec très peu de parts
Power Query :: Importer, nettoyer, fusionner ; les étapes sont rejouées avec Actualiser
# Erreurs et raccourcis
#N/A, #REF!, #DIV/0!, #VALEUR! :: Valeur introuvable, référence supprimée, division par zéro, type incorrect
Ctrl+Flèches / Ctrl+Maj+L :: Aller au bout des données / activer les filtres
Alt+= :: Somme automatique`,
    `# Lire des données
SELECT :: Choisit les colonnes ; éviter SELECT * dans une application
FROM :: Désigne la table
WHERE :: Filtre les lignes
AND, OR, NOT :: Combinent les conditions ; parenthéser les OR
IN, BETWEEN, LIKE :: Liste de valeurs, intervalle, motif avec % et _
IS NULL :: Teste l'absence de valeur (= NULL ne fonctionne pas)
ORDER BY / LIMIT :: Trie et limite le nombre de lignes
DISTINCT :: Supprime les doublons du résultat
AS :: Renomme une colonne ou une table
# Agréger
COUNT(*) / COUNT(colonne) :: Toutes les lignes / les valeurs non nulles
SUM, AVG, MIN, MAX :: Calculs sur un groupe
GROUP BY :: Forme les groupes ; y mettre toute colonne non agrégée
HAVING :: Filtre les groupes après calcul
Ordre d'exécution :: FROM, WHERE, GROUP BY, HAVING, SELECT, ORDER BY
# Relier les tables
Clé primaire / étrangère :: Identifiant unique / référence vers une autre table
INNER JOIN :: Garde les correspondances des deux côtés
LEFT JOIN :: Garde toutes les lignes de gauche
Jointure multiple :: Vérifier le nombre de lignes pour éviter de doubler les totaux
# Aller plus loin
Sous-requête :: Requête imbriquée dans WHERE ou FROM
CASE WHEN :: Crée des catégories dans le résultat
COALESCE :: Remplace NULL par une valeur
UNION ALL :: Empile deux résultats de même structure`,
    `# Préparer
Get Data :: Importer depuis Excel, CSV, base de données ou web
Power Query :: Typer les colonnes, supprimer les erreurs, fusionner
Actualisation :: Rejoue toutes les étapes sur les nouvelles données
# Modéliser
Table de faits :: Les événements chiffrés (ventes)
Table de dimension :: Les axes d'analyse (produit, client, date)
Relation un-à-plusieurs :: De la dimension vers les faits
Table de dates :: Une ligne par jour, marquée comme table de dates
# DAX de base
Mesure / colonne calculée :: La mesure se calcule selon les filtres ; la colonne ligne par ligne
SUM, AVERAGE, COUNTROWS :: Agrégations simples
DISTINCTCOUNT :: Nombre de valeurs différentes
DIVIDE :: Division sans erreur si zéro
CALCULATE :: Change le contexte de filtre
VAR / RETURN :: Nomme des étapes pour lire plus clairement
# Visualiser
Visuels :: Carte, barres, courbe, tableau, carte géographique
Segments et filtres :: Filtres de visuel, de page ou de rapport
Interactions :: Un clic sur un visuel filtre les autres
Info-bulle et extraction :: Détail au survol et page de détail
# Publier
Service Power BI :: Publier, partager par espace de travail, planifier l'actualisation
Lisibilité :: Une question par page, titres explicites, couleurs sobres`,
    `# Concepts
Job :: Enchaînement de composants exécuté d'un bloc
Composant :: Brique de lecture, transformation ou écriture
Liaison Main :: Transporte les lignes
OnSubjobOk :: Lance la suite quand l'étape a réussi
Schéma :: Noms et types des colonnes de chaque flux
# Composants essentiels
tFileInputDelimited / tFileOutputDelimited :: Lire et écrire des CSV
tDBInput / tDBOutput :: Lire et écrire en base
tMap :: Jointures, filtres et calculs
tFilterRow :: Séparer les lignes selon une condition
tUniqRow :: Isoler les doublons
tSortRow / tAggregateRow :: Trier et agréger
tLogRow :: Afficher les lignes pour contrôler
# Bonnes pratiques
Contextes :: Paramètres différents en test et en production
Rejets :: Sortie dédiée aux lignes invalides
Encodage et séparateur :: Vérifier UTF-8 et le délimiteur du fichier`,
    `# Méthode
Question :: Reformuler le besoin en question mesurable
Données :: Source, période, définitions, limites
Nettoyage :: Doublons, valeurs manquantes, unités
Analyse :: Comparer, segmenter, suivre dans le temps
# Restituer
Titre porteur :: Le titre énonce le constat
Un message par visuel :: Retirer tout ce qui ne le sert pas
Axes :: Commencer à zéro pour les barres
Structure :: Contexte, constat, cause probable, recommandation
# Présenter
Durée :: Prévoir une réponse en une phrase puis le détail
Questions :: Préparer les objections et les limites`,
  ],
  INTERMEDIATE: [
    `# CTE et sous-requêtes
WITH :: Nomme une étape réutilisable dans la requête
CTE chaînées :: Plusieurs étapes séparées par des virgules
CTE récursive :: Parcourt une hiérarchie (WITH RECURSIVE)
EXISTS / NOT EXISTS :: Teste la présence d'une ligne liée
# Fenêtres
OVER (PARTITION BY … ORDER BY …) :: Définit le groupe et l'ordre
ROW_NUMBER / RANK / DENSE_RANK :: Numérotation, avec ou sans égalités
LAG / LEAD :: Ligne précédente ou suivante
SUM() OVER :: Cumul progressif
Cadre ROWS BETWEEN :: Moyenne mobile sur N lignes
NTILE :: Découpe en quantiles
# Dates et analyses
date_trunc :: Regroupe par mois, semaine, trimestre
FILTER (WHERE …) :: Agrégation conditionnelle
Cohorte :: Groupe selon le mois de première commande
# Performance
EXPLAIN ANALYZE :: Montre le plan réel
Index :: Sur les colonnes filtrées et jointes
Filtrer tôt :: Réduire les lignes avant de joindre`,
    `# Transformer
Fusionner les requêtes :: Équivalent d'une jointure (gauche, interne, anti)
Ajouter les requêtes :: Empile des tables de même structure
Dépivoter :: Transforme des colonnes mensuelles en lignes
Pivoter :: Opération inverse
Remplir vers le bas :: Complète les cellules vides d'un export
Colonne conditionnelle :: Règles sans écrire de code
# Langage M
let … in :: Suite d'étapes nommées
Table.SelectRows :: Filtre les lignes
Table.AddColumn :: Ajoute une colonne
try … otherwise :: Gère les erreurs
# Robustesse
Paramètres :: Chemins et périodes modifiables
Combiner un dossier :: Une fonction appliquée à chaque fichier
Typage :: Fixer les types avec les paramètres régionaux
Query folding :: Laisser la base exécuter les filtres
Actualisation :: Passerelle pour les sources locales`,
    `# Modèle
Schéma en étoile :: Dimensions simples autour des faits
Grain :: Définir ce que représente une ligne de fait
Direction de filtrage :: Unique par défaut ; le bidirectionnel crée des ambiguïtés
Relation inactive :: Activée avec USERELATIONSHIP
# Contextes
Contexte de ligne :: Dans une colonne calculée ou un itérateur
Contexte de filtre :: Segments, lignes et colonnes du visuel
Transition de contexte :: CALCULATE transforme la ligne en filtre
# Fonctions
CALCULATE / FILTER :: Modifier les filtres
ALL / ALLSELECTED / REMOVEFILTERS :: Ignorer des filtres, pour des parts du total
SUMX / AVERAGEX :: Itérer ligne par ligne
RELATED :: Lire une colonne d'une table liée
SWITCH :: Remplace des IF imbriqués
# Temps
TOTALYTD :: Cumul depuis janvier
SAMEPERIODLASTYEAR :: Même période l'an dernier
DATEADD :: Décalage de période
# Qualité
Mesures nommées clairement :: Dossier et description
Analyseur de performances :: Repérer les visuels lents`,
    `# Décrire
Moyenne, médiane, mode :: Trois mesures du centre
Écart type, variance :: Dispersion autour de la moyenne
Quartiles, écart interquartile :: Étendue de la moitié centrale
Valeurs atypiques :: À comprendre avant de les écarter
Asymétrie :: La moyenne est tirée par la longue queue
# Relier
Corrélation :: De -1 à 1 ; ne mesure que le lien linéaire
Régression simple :: Pente, ordonnée, part expliquée R²
Facteur de confusion :: Troisième variable cachée
# Échantillonner
Population / échantillon :: Le tout / la partie observée
Biais de sélection :: Échantillon non représentatif
Intervalle de confiance :: Fourchette plausible de la valeur
Taille d'échantillon :: Plus grande, plus précise
# Tester
Hypothèse nulle :: Pas de différence
Valeur p :: Compatibilité des données avec l'hypothèse nulle
Erreurs de type I et II :: Faux positif et faux négatif
Test A/B :: Tirage au hasard, durée fixée`,
    `# Choisir le visuel
Comparer :: Barres triées
Évolution :: Courbe
Répartition :: Barres empilées à 100 %
Relation :: Nuage de points
Valeur clé :: Carte avec variation
# Concevoir
Hiérarchie :: L'essentiel en haut à gauche
Couleur :: Une couleur d'accent pour le message
Accessibilité :: Contraste et libellés, pas la couleur seule
# Gouverner
Espaces de travail :: Rôles administrateur, membre, contributeur, lecteur
Sécurité au niveau des lignes :: Rôles filtrant les données
Application :: Diffusion aux lecteurs
Certification :: Signaler les jeux de données fiables
Abonnements et alertes :: Envoi automatique`,
    `# Cadrage
Question et décision :: Ce qui changera selon la réponse
Indicateurs :: Définition écrite et validée
# Construction
Modèle :: Étoile, table de dates, mesures documentées
Contrôles :: Totaux comparés à la source
Performance :: Colonnes inutiles supprimées
# Livraison
Rapport :: Synthèse puis détail
Recommandations :: Action, responsable, échéance
Limites :: Données manquantes et hypothèses`,
  ],
  ADVANCED: [
    `# Python
Types :: str, int, float, bool, list, dict, set, tuple
Compréhension :: [x * 2 for x in valeurs if x > 0]
Fonctions :: Paramètres, valeurs par défaut, retour
Environnement virtuel :: python -m venv .venv
# pandas
read_csv / read_excel / read_sql :: Charger
head, info, describe :: Explorer
loc / iloc :: Sélection par libellé / par position
Filtre booléen :: df[(df.montant > 0) & (df.ville == "Toliara")]
groupby / agg :: Agréger
merge / concat :: Joindre et empiler
pivot_table :: Tableau croisé
isna / fillna / dropna :: Valeurs manquantes
to_datetime / dt :: Dates
apply :: À réserver quand aucune opération vectorisée n'existe
# Visualiser et automatiser
matplotlib / seaborn :: Graphiques
to_excel :: Exporter
Notebook propre :: Exécutable de haut en bas`,
    `# Concevoir
Hypothèse :: Changement attendu, indicateur, sens
Unité de randomisation :: Personne, session ou magasin
Taille d'échantillon :: Dépend de l'effet minimal, de la puissance et du seuil
Durée :: Couvrir au moins un cycle complet
# Statistiques
Seuil alpha :: Risque de faux positif accepté (souvent 5 %)
Puissance :: Chance de détecter un effet réel (souvent 80 %)
Test de proportions / t-test :: Comparer des taux / des moyennes
Intervalle de l'écart :: Montre la taille plausible de l'effet
# Pièges
Arrêt anticipé :: Gonfle les faux positifs
Comparaisons multiples :: Corriger le seuil
Déséquilibre des groupes :: Vérifier la répartition (SRM)
Effet de nouveauté :: S'estompe avec le temps
# Décider
Indicateurs de garde-fou :: Ce qui ne doit pas se dégrader
Significatif ou utile :: Un effet réel peut être trop petit`,
    `# Composantes
Tendance :: Mouvement de fond
Saisonnalité :: Motif qui se répète
Cycle et aléa :: Variations irrégulières
Décomposition :: Séparer les composantes
# Préparer
Index temporel :: Fréquence régulière, trous traités
resample :: Changer de pas de temps
rolling :: Moyenne mobile
Stationnarité :: Différencier si nécessaire
Autocorrélation :: Lien avec les valeurs passées
# Modèles
Naïf saisonnier :: Référence à battre
Lissage exponentiel :: Holt-Winters
ARIMA / SARIMA :: Autorégression et moyenne mobile
Variables externes :: Promotions, jours fériés
# Évaluer
Découpage temporel :: Validation à origine glissante
MAE, RMSE, MAPE :: Mesures d'erreur
Intervalle de prévision :: Incertitude croissante`,
    `# Segmenter
RFM :: Récence, fréquence, montant, notés par quantiles
Mise à l'échelle :: Standardiser avant le clustering
K-means :: Groupes autour de centres ; choisir k
Coude et silhouette :: Aider à choisir le nombre de groupes
Profilage :: Décrire chaque groupe en mots simples
# Scorer
Cible :: Événement daté à prédire
Variables :: Connues avant l'événement
Régression logistique :: Probabilité interprétable
Courbe de gain, lift :: Intérêt de cibler les meilleurs scores
Calibration :: Les probabilités correspondent aux fréquences
# Agir
Action par segment :: Offre, canal, fréquence
Groupe témoin :: Mesurer l'effet réel
Suivi :: Réviser les segments`,
    `# Cadrer
Décideur :: Qui décide quoi et quand
Critère de succès :: Chiffré à l'avance
# Argumenter
Pyramide :: Conclusion d'abord, preuves ensuite
Impact :: En ariary, en heures ou en clients
Options :: Au moins deux, avec coûts et risques
# Incertitude
Fourchette :: Scénarios bas, central, haut
Hypothèses :: Les écrire et dire leur effet
# Suivre
Décision consignée :: Responsable et date de revue`,
    `# Déroulé
Référence simple :: Règle métier ou moyenne
Jeu de test :: Mis de côté dès le début
Évaluation métier :: Gain attendu des actions
# Livrables
Notebook :: Reproductible
Synthèse :: Une page pour le comité
Plan d'action :: Étapes, coûts, mesure de l'effet
Limites :: Ce que l'étude ne permet pas de conclure`,
  ],
  EXPERT: [
    `# Structurer
North Star :: Indicateur principal de valeur
Arbre de métriques :: Décomposition en leviers
Indicateur avancé / retardé :: Prédit / constate
Garde-fous :: Qualité, coût, satisfaction
# Définir
Fiche d'indicateur :: Formule, périmètre, source, responsable
Cible :: Référence et horizon
# Éviter
Loi de Goodhart :: Une mesure devenue objectif se déforme
Indicateurs de vanité :: Sans lien avec une décision
Revue régulière :: Retirer ce qui n'est plus utile`,
    `# Fondements
Contrefactuel :: Ce qui se serait passé sans l'action
Confusion :: Variable liée à la cause et à l'effet
Graphe causal (DAG) :: Rendre les hypothèses visibles
Collisionneur :: Contrôler cette variable crée un biais
# Méthodes
Expérience aléatoire :: Référence quand elle est possible
Différence de différences :: Tendances parallèles
Appariement / score de propension :: Comparer des semblables
Régression sur discontinuité :: Autour d'un seuil
Variables instrumentales :: Source de variation externe
Contrôle synthétique :: Témoin reconstruit
# Vérifier
Tests placebo :: L'effet ne doit pas apparaître où il est impossible
Sensibilité :: Robustesse aux hypothèses`,
    `# Concept
Couche sémantique :: Définitions communes entre données et outils
Entités, dimensions, mesures :: Vocabulaire du modèle
# Mise en œuvre
Définitions en code :: Versionnées et relues
Tests :: Valeurs attendues sur des cas connus
Documentation :: Visible des utilisateurs
# Usage
Libre-service encadré :: Explorer sans redéfinir
Droits :: Selon le rôle
Changement :: Annoncer et dater les évolutions`,
    `# Rôles
Propriétaire :: Responsable du jeu de données
Référent :: Veille à la qualité au quotidien
# Qualité
Dimensions :: Exactitude, complétude, cohérence, fraîcheur, unicité
Seuils :: Mesurés et suivis
# Protection
Données personnelles :: Finalité, minimisation, durée de conservation
Accès :: Moindre privilège, revue périodique
Anonymisation / pseudonymisation :: Irréversible / réversible avec clé
Registre :: Traitements recensés`,
    `# Prioriser
Impact et effort :: Matrice simple
Capacité :: Réserver du temps pour la dette et le support
# Encadrer
Relecture :: Entre pairs
Montée en compétences :: Objectifs individuels
# Influencer
Parties prenantes :: Attentes et fréquence de contact
Impact :: Décisions prises, gains constatés
Récit :: Relier les analyses à la stratégie`,
    `# Diagnostic
Usages :: Qui consomme quoi
Maturité :: Données, outils, compétences, culture
# Feuille de route
Jalons :: Livrables mesurables par trimestre
Budget :: Outils, personnes, formation
Risques :: Probabilité, impact, parade
# Adoption
Champions :: Relais dans les équipes
Mesure :: Usage et décisions influencées`,
  ],
};
