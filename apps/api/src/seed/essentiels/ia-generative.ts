import type { DomainEssentials } from '../format.js';

export const genaiEssentials: DomainEssentials = {
  BEGINNER: [
    `# Vocabulaire
IA, machine learning, deep learning :: Ensembles emboîtés
IA générative :: Produit du texte, des images, du son, du code
LLM :: Grand modèle de langage
Token :: Morceau de texte traité et facturé
Fenêtre de contexte :: Quantité de texte prise en compte
Entraînement / inférence :: Apprentissage / utilisation
Température :: Règle la variété des réponses
# Limites
Hallucination :: Réponse fausse mais crédible
Date de connaissance :: Événements récents ignorés sans recherche
Biais :: Hérités des données
Calculs :: À vérifier ou confier à un outil
Confidentialité :: Selon le service utilisé
# Bon réflexe
Vérifier :: Sources fiables pour tout fait important`,
    `# Structure
Rôle :: Qui doit répondre
Contexte :: Situation, public, objectif
Tâche :: Verbe d'action précis
Format :: Longueur, liste, tableau, ton
Contraintes :: Ce qu'il faut éviter, et pourquoi
# Techniques
Zéro exemple :: Consigne seule
Quelques exemples :: Montrer le résultat attendu
Étapes :: Demander de procéder pas à pas
Délimiteurs :: Séparer les documents des consignes
Chaînage :: Une étape par prompt
Itération :: Corriger à partir de la réponse
Question en retour :: Demander les informations manquantes
# Vérifier
Cas d'essai :: Tester sur plusieurs entrées
Bibliothèque :: Conserver les prompts qui marchent`,
    `# Assistants
ChatGPT, Claude, Gemini, Copilot :: Rédiger, résumer, traduire, analyser
Fichiers :: Lire documents, tableaux, images
Recherche web :: Informations récentes avec sources
# Création
Images :: Sujet, style, cadrage, lumière
Audio :: Synthèse vocale et transcription
Vidéo :: Scènes courtes, montage assisté
Code :: Explications et exemples
# Choisir
Tâche :: L'outil adapté
Données :: Conditions de conservation
Coût et limites :: Offre gratuite ou payante
Droits :: Usage commercial des contenus`,
    `# Concepts
No-code :: Assembler sans programmer
Déclencheur :: Événement de départ
Action :: Étape exécutée
Condition :: Orienter le flux
Variable :: Donnée transmise entre étapes
# Outils
n8n :: Flux visuels, hébergeable chez soi
Zapier :: Connecteurs prêts à l'emploi
Assistants personnalisés :: Consignes et documents permanents
# Fiabiliser
Test :: Avec des données fictives
Erreurs :: Notification et reprise
Validation humaine :: Avant envoi
Quotas :: Surveiller les exécutions`,
    `# Éthique
Transparence :: Signaler l'usage de l'IA
Équité :: Contrôler les biais
Responsabilité :: Une personne décide
# Données
Personnelles :: Ne pas saisir sans autorisation
Confidentielles :: Outils approuvés uniquement
Anonymiser :: Retirer les identifiants
# Droit et sécurité
Droit d'auteur :: Sources et contenus produits
Désinformation :: Deepfakes et vérification
Hameçonnage :: Messages plus crédibles
Mots de passe :: Jamais dans un prompt`,
    `# Projet
Problème :: Répétitif, mesurable
Solution :: Assistant ou flux
Données :: Sources autorisées
# Évaluer
Cas normaux et pièges :: Au moins cinq
Gain :: Temps ou qualité
Limites :: Quand transmettre à un humain
Présentation :: Montrer l'usage réel et ses limites`,
  ],
  INTERMEDIATE: [
    `# Modèles de prompts
Variables :: Parties remplaçables
Balises :: Délimiter chaque bloc
Instructions positives :: Dire quoi faire
Motif :: Expliquer l'intention
# Sorties
JSON :: Schéma attendu
Validation :: Rejeter et redemander
Valeur inconnue :: Prévoir « autre » ou « absent »
# Évaluer
Jeu d'exemples :: Représentatif
Critères :: Exactitude, format, ton
Versions :: Comparer avant d'adopter`,
    `# Documents
Qualité :: À jour, sans contradictions
Découpage :: Passages cohérents avec titres
Métadonnées :: Source, date, droits
# Recherche
Mots-clés et sens :: Deux approches complémentaires
Nombre de passages :: Assez sans noyer
# Réponses
Ancrage :: Uniquement à partir des extraits
Citations :: Titre et passage
Absence :: Dire « je ne trouve pas »
# Entretien
Mise à jour :: Réindexer
Retours :: Corriger les documents`,
    `# Nœuds
Webhook, planification :: Déclencheurs
HTTP Request :: Appeler une API
Set / Edit Fields :: Préparer les données
IF / Switch / Merge :: Orienter et réunir
Code :: Transformations spécifiques
# Fiabilité
Reprises :: Sur erreurs passagères
Flux d'erreur :: Alerter
Idempotence :: Identifiants traités
Lots :: Respecter les limites d'API
# Contrôle
Approbation :: Attente d'une réponse humaine
Identifiants :: Coffre intégré
Journal d'exécutions :: Diagnostiquer
Environnements :: Tester avant d'activer`,
    `# HTTP
Méthodes :: GET, POST, PUT, DELETE
En-têtes :: Content-Type, Authorization
Corps JSON :: Données structurées
Codes :: 2xx, 4xx, 5xx ; 429 trop de demandes
# Authentification
Clé d'API, jeton, OAuth :: Prouver l'accès
# Intégrer
Webhook :: Réception d'événements
Signature :: Vérifier l'expéditeur
Pagination :: Tout récupérer
Documentation :: Lire limites et formats`,
    `# Qualité
Taux de réussite :: Sur un jeu fixe
Relecture :: Échantillon régulier
# Coûts
Tokens :: Entrée et sortie
Modèle adapté :: Léger pour les tâches simples
Budget et alertes :: Plafonner
# Conformité
Données personnelles :: Registre et durée
Fournisseurs :: Conditions vérifiées
Traçabilité :: Qui a produit quoi`,
    `# Livrer
Besoin et critère :: Chiffrés
Flux :: Commenté
Évaluation :: Grille et résultats
Mode d'emploi :: Pour l'équipe
Reprise manuelle :: En cas de panne
Validation humaine :: Avant tout envoi
Sécurité :: Données autorisées et secrets protégés`,
  ],
  ADVANCED: [
    `# Requête
Modèle, messages, système :: Éléments principaux
max_tokens :: Longueur maximale de sortie
Température :: Variabilité
# Réponse
Contenu et raison d'arrêt :: Vérifier la troncature
Usage :: Tokens consommés
# Fonctions
Sorties structurées :: Schéma imposé
Diffusion :: Affichage progressif
Outils :: Appels demandés par le modèle
Images et documents :: Entrées multimodales
# Robustesse
Délais et reprises :: 429 et 5xx
Cache de prompts :: Contexte répété
Traitement par lots :: Moins cher si non urgent
Clés :: Côté serveur`,
    `# Indexer
Ingestion :: Extraction de texte
Découpage :: Taille et recouvrement
Embeddings :: Vecteurs de sens
Base vectorielle :: Recherche par proximité
# Retrouver
Similarité cosinus :: Mesure courante
Hybride :: Vectorielle et lexicale (BM25)
Réordonnancement :: Affiner le classement
Filtres :: Métadonnées et droits
Réécriture de requête :: Clarifier la question
# Générer
Contexte et citations :: Ancrer
Refus :: Si rien de pertinent
# Mesurer
Rappel des passages :: La recherche trouve-t-elle
Fidélité :: La réponse suit-elle les sources`,
    `# Boucle
Observer, décider, agir :: Jusqu'à l'objectif
Appel d'outil :: Nom et arguments JSON
Résultat :: Renvoyé au modèle
# Outils
Description claire :: Quand l'utiliser
Schéma strict :: Valider les arguments
Erreurs lisibles :: Permettre la correction
MCP :: Protocole de connexion aux outils
# Garde-fous
Nombre d'étapes et budget :: Bornés
Droits minimaux :: Lecture d'abord
Confirmation :: Actions irréversibles
Bac à sable :: Exécuter le code isolément
Traces :: Rejouer les décisions`,
    `# Jeu de test
Référence :: Questions et attentes
Diversité :: Cas limites inclus
# Mesures
Exactes :: Format, présence, calcul
Juge modèle :: Grille notée et étalonnée
Humain :: Échantillon
RAG :: Pertinence, fidélité
Agent :: Réussite de tâche et étapes
# Suivi
Régression :: Avant chaque livraison
Production :: Retours et échantillons
Statistiques :: Plusieurs essais`,
    `# Menaces
Injection directe :: Par l'utilisateur
Injection indirecte :: Par un document ou une page
Exfiltration :: Données envoyées ailleurs
Sorties dangereuses :: Code ou liens exécutés
# Défenses
Moindre privilège :: Outils limités
Séparation :: Données non fiables isolées
Filtrage et validation :: Entrées et sorties
Confirmation humaine :: Actions sensibles
Journalisation :: Sans secrets
Référentiel :: OWASP pour les applications LLM`,
    `# Projet
Architecture :: API, recherche, outils
Évaluation :: Tableau comparatif
Sécurité :: Attaques testées
Coût et latence :: Mesurés
Démonstration :: Cas réussis et échecs
Documentation :: Installation, limites et exploitation
Garde-fous :: Droits minimaux et confirmations`,
  ],
  EXPERT: [
    `# Options
Prompt :: Comportement et format
RAG :: Connaissances à jour
Ajustement fin :: Style ou tâche stable à grand volume
Combinaison :: Souvent la bonne réponse
# Modèles
Propriétaires / ouverts :: Facilité / maîtrise
Taille :: Qualité contre latence et coût
Hébergement :: API, cloud privé, local
# Décider
Critères chiffrés :: Avant les essais
Dépendance :: Prévoir le changement de modèle`,
    `# Données
Exemples :: Représentatifs et cohérents
Séparation :: Entraînement, validation, test
Qualité :: Relecture humaine
# Méthodes
Supervisé :: Paires entrée-sortie
LoRA / QLoRA :: Peu de paramètres, peu de mémoire
Distillation :: Un petit modèle imite un grand
Préférences :: Apprendre des comparaisons
# Contrôler
Surapprentissage :: Suivre la validation
Comparaison :: Avec la meilleure référence
Droits et confidentialité :: Sur les données utilisées`,
    `# Dispositif
Jeu versionné :: Enrichi des incidents
Barrière de livraison :: Seuils bloquants
En ligne :: Tests A/B et indicateurs
# Mesures
Qualité, sécurité, latence, coût :: Suivies ensemble
Variabilité :: Répéter les essais
Juges :: Réétalonnés régulièrement
Traçabilité :: Associer chaque résultat à sa version`,
    `# Latence
Diffusion :: Premier mot rapide
Parallélisme :: Appels indépendants
Cache :: Prompts et réponses
# Coût
Routage :: Modèle selon la difficulté
Contexte :: Réduire et résumer
Lots :: Tâches différées
# Fiabilité
Repli :: Autre modèle ou réponse prévue
Limites de débit :: File d'attente
Observabilité :: Traces par requête
Versions :: Épingler et migrer avec évaluation`,
    `# Risques
Erreur, biais, fuite, abus :: À évaluer par usage
Tests adverses :: Réguliers
# Contrôles
Garde-fous :: Entrées, sorties, outils
Supervision humaine :: Décisions importantes
# Cadre
Registre des usages :: Responsable et niveau de risque
Réglementation :: Suivre les textes applicables
Incident :: Procédure de retrait`,
    `# Dossier
Objectifs :: Qualité, latence, coût
Architecture :: Modèles, données, outils
Évaluation :: Protocole
Déploiement :: Progressif avec critères d'arrêt
Exploitation :: Rôles et alertes
Risques :: Garde-fous et plan de repli
Soutenance :: Justifier chaque choix par une mesure`,
  ],
};
