import type { DomainEssentials } from '../format.js';

export const datascienceEssentials: DomainEssentials = {
  BEGINNER: [
    `# Outils
GitHub Copilot :: Suggestions dans l'éditeur
Claude Code :: Agent en terminal et éditeur
Cursor :: Éditeur intégrant l'IA
# Bien demander
Contexte :: Fichiers, erreur exacte, version
Objectif :: Résultat attendu et contraintes
Petites tâches :: Une à la fois
Explication :: Demander le pourquoi
# Vérifier
Relire :: Chaque ligne modifiée
Tester :: Avant d'accepter
Git :: Commiter avant de laisser modifier
Sécurité :: Aucun secret partagé
# Limites
API inventées :: Contrôler la documentation
Autorisations :: Approuver les commandes lancées`,
    `# Interfaces
Décrire :: Composants, états, données
Itérer :: Ajuster par petites demandes
Accessibilité :: La demander et la vérifier
# API
Spécifier :: Routes, entrées, erreurs
Contrôler :: Validation et droits
# Déboguer
Reproduire :: Étapes et message complet
Hypothèse :: Demander les causes possibles
Corriger la cause :: Pas seulement le symptôme
# Tester
Cas normaux et limites :: Les lister
Test d'abord :: Voir l'échec puis corriger
Revue :: Les tests vérifient-ils vraiment`,
    `# Text-to-SQL
Schéma :: Tables, colonnes, relations
Définitions :: Sens métier des champs
Dialecte :: PostgreSQL, MySQL
Lecture seule :: Protéger la base
# Contrôles
Jointures :: Pas de doublons
Filtres de date :: Bornes exactes
Recoupement :: Échantillon calculé à la main
# Tableurs
Copilot Excel :: Formules, résumés, graphiques
Copilot Power BI :: Mesures et pages
Analyse de fichiers :: Demander le code utilisé
# Prudence
Données sensibles :: Outils autorisés
Chiffres :: Calculés, pas estimés par le modèle`,
    `# Appel
Clé d'API :: Variable d'environnement
Côté serveur :: Jamais dans le navigateur
Messages :: Rôles utilisateur et assistant
Consigne système :: Comportement attendu
Paramètres :: Modèle et longueur maximale
# Application
Historique :: Renvoyé à chaque appel
Diffusion :: Réponse progressive
Erreurs :: Délais, limites, reprises
Interface :: État d'attente et d'échec
# Coûts
Tokens :: Entrée et sortie
Limites :: Taille et fréquence par utilisateur
Budget :: Alerte de dépense`,
    `# RAG
Découper :: Documents en passages
Vectoriser :: Embeddings
Chercher :: Passages proches
Répondre :: Avec les extraits cités
# Agents
Outil :: Fonction mise à disposition
Boucle :: Décider, agir, observer
Garde-fous :: Étapes limitées et confirmations`,
    `# Réalisation
Besoin :: Web ou data
Architecture :: Où intervient l'IA
Contrôle :: Comment vérifier ses sorties
# Présentation
Démonstration :: Parcours réel
Apports et corrections :: Ce que vous avez changé
Limites :: Dites clairement
Sécurité :: Clés côté serveur`,
  ],
  INTERMEDIATE: [
    `# Charger et voir
read_csv, head, shape, info :: Premier regard
describe, value_counts :: Résumés
dtypes, astype :: Types
# Nettoyer
Manquants :: isna, fillna, dropna, imputation
Doublons :: duplicated, drop_duplicates
Atypiques :: Quartiles, boîte à moustaches
# Visualiser
Histogramme, boîte :: Distributions
Nuage de points :: Relations
Matrice de corrélation :: Liens linéaires
# Préparer
Catégories :: One-hot ou ordinal
Dates :: Extraire des variables
Mise à l'échelle :: Standardiser, normaliser`,
    `# Modèles
Linéaire :: y = somme pondérée + constante
Polynomiale :: Relations courbes
Arbres et forêts :: Non linéarités
# Régularisation
Ridge (L2) :: Réduit les coefficients
Lasso (L1) :: En annule certains
alpha :: Force de la pénalité
# Évaluer
MAE, RMSE :: Erreurs
R² :: Part de variance expliquée
Résidus :: Ne doivent pas montrer de motif
Référence :: Prédire la moyenne
# scikit-learn
fit, predict, score :: Interface commune
train_test_split :: Séparer`,
    `# Modèles
Régression logistique :: Référence interprétable
k plus proches voisins :: Selon la proximité
Arbre, forêt, boosting :: Puissants sur tableaux
SVM :: Marge maximale
# Mesures
Matrice de confusion :: Vrais et faux positifs et négatifs
Précision, rappel, F1 :: Qualité sur la classe positive
ROC AUC, PR AUC :: Classement des scores
Seuil :: Selon le coût des erreurs
# Déséquilibre
Stratifier :: Garder les proportions
class_weight :: Pondérer
Rééchantillonner :: Sur l'entraînement seulement`,
    `# Valider
K plis :: Moyenne et écart
Stratifié, groupé, temporel :: Selon les données
Jeu de test final :: Une seule fois
# Pipelines
Pipeline :: Préparation et modèle ensemble
ColumnTransformer :: Traiter par type
# Régler
GridSearchCV / RandomizedSearchCV :: Chercher les hyperparamètres
Validation imbriquée :: Estimation honnête
# Diagnostiquer
Courbes d'apprentissage :: Plus de données utiles ?
Biais / variance :: Sous- ou surapprentissage
Fuite :: Cible ou futur dans les variables`,
    `# Expliquer
Coefficients :: Modèles linéaires
Importance par permutation :: Tout modèle
Dépendance partielle :: Effet moyen d'une variable
SHAP :: Contributions par prédiction
# Responsabilité
Équité :: Mesures par groupe
Variables sensibles et proxys :: À surveiller
Limites :: Domaine de validité
# Communiquer
Mots simples :: Ce que le modèle fait et ne fait pas`,
    `# Livrable
Notebook reproductible :: Graine et versions
Référence et modèles :: Tableau comparatif
Évaluation finale :: Sur le test
Synthèse :: Une page
Limites :: Domaine de validité du modèle
Interprétation :: Variables influentes et biais observés
Reproduction :: Instructions pour relancer le notebook`,
  ],
  ADVANCED: [
    `# Réseau
Neurone et couche :: Somme pondérée puis activation
Activations :: ReLU, sigmoïde, softmax
Perte :: Entropie croisée, erreur quadratique
Gradient et rétropropagation :: Apprendre
Optimiseurs :: SGD, Adam
Époque, lot, taux d'apprentissage :: Réglages clés
# PyTorch
Tenseur :: Tableau sur CPU ou GPU
nn.Module :: Définir le modèle
Dataset et DataLoader :: Alimenter
train() / eval() :: Modes
no_grad :: Évaluer sans gradient
# Généraliser
Dropout, weight decay :: Régulariser
Arrêt anticipé :: Stopper à temps
Normalisation par lot :: Stabiliser`,
    `# Convolutions
Filtre, pas, remplissage :: Paramètres
Pooling :: Réduire la taille
Architectures :: ResNet, EfficientNet
# Données
Redimensionner et normaliser :: Comme à l'entraînement d'origine
Augmentation :: Rotation, recadrage, couleur
# Transfert
Geler :: N'entraîner que la tête
Affiner :: Dégeler avec un petit taux
# Tâches
Classification, détection, segmentation :: Niveaux de détail
Métriques :: Exactitude, F1, IoU, mAP`,
    `# Texte
Tokenisation :: Sous-mots
Embeddings :: Vecteurs
Attention :: Pondérer le contexte
Transformeur :: Encodeur et décodeur
# Hugging Face
AutoTokenizer, AutoModel :: Charger
pipeline :: Usage rapide
Trainer :: Affiner
# Tâches
Classification, extraction, résumé, traduction :: Courantes
# Évaluer
F1, exactitude :: Classification
ROUGE, BLEU :: Texte généré, avec relecture
Langue :: Tester en français et en malgache selon l'usage`,
    `# Observer
Courbes de perte :: Entraînement et validation
Surapprendre un lot :: Vérifier le code
Gradients :: Explosion ou disparition
# Corriger
Taux d'apprentissage :: Premier réglage
Données :: Qualité avant architecture
Analyse d'erreurs :: Par catégorie
# Suivre
MLflow, TensorBoard :: Paramètres et métriques
Graines et versions :: Reproduire
Points de sauvegarde :: Reprendre`,
    `# Matériel
CPU, GPU :: Calcul parallèle
Mémoire vidéo :: Limite la taille de lot
# Optimiser
Précision mixte :: Plus rapide, moins de mémoire
Accumulation de gradients :: Simuler un grand lot
Chargement :: num_workers
# Coûts
Location à l'heure :: Arrêter après usage
Instances interruptibles :: Moins chères, avec reprises`,
    `# Livrable
Données et protocole :: Décrits
Référence :: Comparée
Résultats :: Métriques et exemples
Limites :: Usages déconseillés
Courbes :: Apprentissage et validation commentées
Analyse d'erreurs :: Exemples et causes probables
Coût :: Temps de calcul et matériel utilisé`,
  ],
  EXPERT: [
    `# Versionner
Code :: Git
Données :: Empreintes ou outil dédié (DVC)
Modèles :: Registre avec statut
# Environnement
Dépendances figées :: Fichier de verrouillage
Conteneur :: Même exécution partout
# Traçabilité
Paramètres et métriques :: Par exécution
Graines :: Limiter l'aléa
Pipeline :: Une commande pour tout reconstruire`,
    `# Modes
En ligne :: API à faible latence
Par lots :: Scores périodiques
Embarqué :: Sur l'appareil
# API
Validation des entrées :: Schéma strict
Santé et version :: Exposées
Latence :: Mesurée au 95e centile
# Livraison
Canari, ombre, A/B :: Comparer sans risque
Retour arrière :: Immédiat
Cohérence des variables :: Même calcul qu'à l'entraînement`,
    `# Surveiller
Qualité des entrées :: Manquants et plages
Dérive des données :: Distance entre distributions (PSI)
Dérive de concept :: La relation change
Performance :: Dès que la vérité arrive
Métier :: Effet réel
# Alerter
Seuils :: Avec responsable
Tableau de bord :: Tendances
Journal des prédictions :: Avec respect de la vie privée`,
    `# Pipeline
Ingestion, contrôle, entraînement, évaluation, livraison :: Enchaînés
Orchestrateur :: Airflow ou équivalent
# Portes
Données valides :: Sinon arrêt
Meilleur que l'actuel :: Condition de promotion
Tests :: Équité et non-régression
Approbation :: Pour les modèles sensibles
# Déclencher
Calendrier, dérive, nouveaux labels :: Selon le besoin`,
    `# Documenter
Fiche modèle :: Usage, données, performances, limites
Fiche de données :: Origine et biais
# Équité
Métriques par groupe :: Écarts suivis
Explications :: Adaptées au public
# Droits
Recours humain :: Contester une décision
Vie privée :: Minimiser et protéger
Responsable :: Désigné`,
    `# Chaîne complète
Reproductibilité, déploiement, surveillance :: Réunis
Démonstration :: Dérive provoquée et réponse
Documentation :: Rôles et procédures
Portes de qualité :: Conditions de promotion du modèle
Surveillance :: Dérive, performance et indicateur métier
Retour arrière :: Procédure testée
Responsabilité :: Fiche modèle et personne désignée`,
  ],
};
