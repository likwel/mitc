/** Niveau débutant : les 5 modules du « Syllabus formations ». */
import type { Formation } from './format.js';

export const beginner: Formation[] = [
  {
    domain: 'web',
    level: 'BEGINNER',
    title: 'Développement Web : initiation accélérée',
    subtitle:
      'Créez une première application web complète : interface, serveur, API et base de données',
    prerequisites: 'Aucun. Savoir utiliser un ordinateur. PC portable personnel conseillé.',
    objective:
      'Comprendre comment fonctionne une application web de A à Z et réaliser une première application simple (interface, serveur, API et base de données).',
    outcomes: [
      'Créer des pages web structurées et responsives avec HTML5, CSS3 et Bootstrap',
      'Ajouter de l’interactivité avec JavaScript',
      'Comprendre le rôle du back-end et créer une petite API REST avec Node.js/Express',
      'Stocker et lire des données dans une base SQL (MySQL)',
      'Versionner son code avec Git et publier son site en ligne',
    ],
    themes: [
      [
        'Introduction au web, HTML5 et CSS3',
        8,
        ['Fonctionnement d’Internet', 'Client/serveur', 'Balises', 'Mise en forme', 'Formulaires'],
      ],
      [
        'Responsive design et Bootstrap',
        4,
        ['Mobile first', 'Grille', 'Composants prêts à l’emploi', 'Maquette simple'],
      ],
      [
        'JavaScript essentiel et DOM',
        8,
        ['Variables', 'Conditions', 'Boucles', 'Fonctions', 'Événements', 'fetch'],
      ],
      ['Back-end et API REST', 8, ['Node.js', 'Express', 'Routes', 'JSON', 'Tester avec Postman']],
      [
        'Base de données',
        4,
        ['Concepts', 'SQL de base (SELECT, INSERT, UPDATE, DELETE)', 'Connexion à l’API'],
      ],
      [
        'Git, déploiement et mini-projet',
        4,
        ['Git/GitHub', 'Hébergement gratuit', 'Mini-application complète'],
      ],
    ],
    tools: [
      'VS Code',
      'HTML/CSS',
      'JavaScript',
      'Bootstrap',
      'Node.js',
      'Express',
      'MySQL',
      'Postman',
      'Git/GitHub',
    ],
    deliverable: 'Mini-application web (front + API + base de données) mise en ligne.',
    quiz: [
      [
        'Dans une application web, qui envoie la requête ?',
        'Le client (navigateur)',
        ['La base de données', 'Le fichier CSS'],
        'Le client demande, le serveur répond.',
      ],
      [
        'Quelle requête SQL lit des données ?',
        'SELECT',
        ['INSERT', 'DELETE'],
        'SELECT lit sans modifier.',
      ],
      [
        'Que fait « mobile first » ?',
        'Concevoir d’abord pour les petits écrans',
        ['Interdire l’affichage sur ordinateur', 'Créer une application Android'],
        'La mise en page s’enrichit ensuite pour les grands écrans.',
      ],
    ],
  },
  {
    domain: 'analyst',
    level: 'BEGINNER',
    title: 'Data Analyst : Excel, SQL, Power BI et Talend',
    subtitle:
      'Collectez, nettoyez, analysez et présentez des données avec les outils de l’entreprise',
    prerequisites: 'Aucun. Notions de calcul de base. PC portable personnel conseillé.',
    objective:
      'Apprendre à collecter, nettoyer, analyser et présenter des données avec les outils les plus utilisés en entreprise.',
    outcomes: [
      'Analyser des données avec Excel (formules, tableaux croisés dynamiques)',
      'Interroger une base de données avec SQL',
      'Créer un tableau de bord interactif avec Power BI',
      'Découvrir Talend pour préparer et nettoyer les données',
      'Présenter des résultats clairs sous forme de recommandations',
    ],
    themes: [
      [
        'Excel pour l’analyse',
        8,
        [
          'Formules',
          'RECHERCHEV/XLOOKUP',
          'Tableaux croisés dynamiques',
          'Graphiques',
          'Power Query',
        ],
      ],
      ['SQL pour l’analyse', 8, ['SELECT', 'Filtres', 'GROUP BY', 'Jointures', 'Sous-requêtes']],
      ['Power BI', 8, ['Import', 'Modélisation', 'Mesures DAX de base', 'Visuels', 'Publication']],
      ['Initiation à Talend', 3, ['Import de fichiers', 'Nettoyage', 'Transformation', 'Export']],
      [
        'Mini-projet et data storytelling',
        3,
        ['Analyse d’un jeu de données réel', 'Dashboard', 'Présentation orale'],
      ],
    ],
    tools: [
      'Excel',
      'Power Query',
      'SQL (MySQL/PostgreSQL)',
      'Power BI Desktop',
      'Talend Open Studio',
    ],
    deliverable: 'Tableau de bord Power BI et présentation des résultats.',
    quiz: [
      [
        'Quel outil Excel résume un grand tableau par catégories ?',
        'Le tableau croisé dynamique',
        ['La mise en forme conditionnelle', 'La fusion de cellules'],
        'Il agrège les données sans formule.',
      ],
      [
        'Quelle clause SQL regroupe les lignes pour les agréger ?',
        'GROUP BY',
        ['ORDER BY', 'WHERE'],
        'GROUP BY forme les groupes que l’on agrège.',
      ],
      [
        'Dans Power BI, à quoi sert le DAX ?',
        'À écrire des mesures et des calculs',
        ['À importer des images', 'À publier un site web'],
        'DAX est le langage de calcul de Power BI.',
      ],
    ],
  },
  {
    domain: 'engineer',
    level: 'BEGINNER',
    title: 'Data Engineer : outils et pipelines de données',
    subtitle: 'Construisez un premier pipeline de données : collecte, transformation et stockage',
    prerequisites: 'Aucun, mais le module Data Analyst (ou notions de SQL) est un plus.',
    objective:
      'Découvrir le métier de data engineer et construire un premier pipeline de données (collecte, transformation, stockage).',
    outcomes: [
      'Comprendre l’architecture d’une plateforme de données (base, data warehouse, data lake)',
      'Écrire des scripts Python pour manipuler des données',
      'Construire un flux ETL avec Talend',
      'Planifier un pipeline avec Apache Airflow (initiation)',
      'Connaître les notions de cloud, Big Data (Spark, Kafka) et de modélisation en étoile',
    ],
    themes: [
      [
        'Fondamentaux data et Linux',
        4,
        ['Rôles data', 'Architectures', 'SQL de rappel', 'Commandes Linux de base'],
      ],
      ['Python pour la data', 6, ['Syntaxe', 'Fichiers CSV/JSON', 'pandas', 'Appels d’API']],
      ['ETL avec Talend', 6, ['Jobs', 'Connecteurs', 'Transformations', 'Chargement en base']],
      [
        'Orchestration avec Airflow',
        4,
        ['Notion de DAG', 'Tâches', 'Planification', 'Supervision'],
      ],
      [
        'Entrepôt de données et modélisation',
        4,
        ['Modèle en étoile', 'Tables de faits et dimensions', 'PostgreSQL'],
      ],
      [
        'Cloud et Big Data (notions)',
        3,
        ['AWS/GCP/Azure', 'Stockage objet', 'Introduction à Spark et Kafka'],
      ],
      [
        'Mini-projet pipeline',
        3,
        ['Pipeline complet : collecte, transformation, chargement, restitution'],
      ],
    ],
    tools: [
      'Linux',
      'Python',
      'pandas',
      'Talend',
      'Apache Airflow',
      'PostgreSQL',
      'Docker (démonstration)',
      'Notions AWS/GCP',
    ],
    deliverable: 'Pipeline de données fonctionnel documenté.',
    quiz: [
      [
        'Que signifie ETL ?',
        'Extraire, transformer, charger',
        ['Écrire, tester, livrer', 'Exporter, trier, lister'],
        'Ce sont les trois étapes d’un flux de données.',
      ],
      [
        'Dans Airflow, qu’est-ce qu’un DAG ?',
        'Un graphe de tâches sans cycle',
        ['Une base de données', 'Un tableau de bord'],
        'Il décrit les tâches et leur ordre.',
      ],
      [
        'Que contient une table de faits ?',
        'Les mesures à analyser',
        ['Les libellés descriptifs uniquement', 'Les mots de passe'],
        'Les dimensions décrivent, les faits mesurent.',
      ],
    ],
  },
  {
    domain: 'genai',
    level: 'BEGINNER',
    title: 'Intelligence Artificielle générative',
    subtitle:
      'Utilisez l’IA générative efficacement et de façon responsable pour produire et automatiser',
    prerequisites: 'Aucun. Savoir utiliser internet.',
    objective:
      'Comprendre l’IA générative et l’utiliser efficacement et de façon responsable pour produire du texte, des images et automatiser des tâches.',
    outcomes: [
      'Comprendre le fonctionnement et les limites des modèles de langage (LLM)',
      'Rédiger des prompts efficaces et structurés',
      'Utiliser les principaux outils d’IA (texte, image, audio, vidéo)',
      'Automatiser des tâches simples avec des outils no-code',
      'Appliquer les bonnes pratiques : éthique, confidentialité, vérification des réponses',
    ],
    themes: [
      [
        'Fondamentaux de l’IA générative',
        4,
        ['IA', 'Machine learning', 'LLM', 'Tokens', 'Hallucinations', 'Limites'],
      ],
      [
        'Prompt engineering',
        8,
        ['Rôle', 'Contexte', 'Format', 'Exemples', 'Itération', 'Chaînage de prompts'],
      ],
      [
        'Panorama des outils d’IA',
        8,
        ['ChatGPT, Claude, Gemini, Copilot', 'Génération d’images, d’audio et de vidéo'],
      ],
      [
        'Automatisation no-code',
        5,
        ['Assistants personnalisés', 'n8n/Zapier', 'Flux de travail automatisés'],
      ],
      [
        'Éthique, sécurité et droit',
        2,
        ['Biais', 'Protection des données', 'Droit d’auteur', 'Usage responsable'],
      ],
      ['Mini-projet', 3, ['Assistant ou flux de travail IA pour un cas métier']],
    ],
    tools: [
      'ChatGPT',
      'Claude',
      'Gemini',
      'Microsoft Copilot',
      'Générateurs d’images',
      'n8n/Zapier',
    ],
    deliverable: 'Un assistant ou flux de travail IA prêt à l’emploi.',
    quiz: [
      [
        'Qu’appelle-t-on une hallucination ?',
        'Une réponse fausse présentée avec assurance',
        ['Une panne du serveur', 'Une image floue'],
        'Toute réponse importante se vérifie.',
      ],
      [
        'Qu’est-ce qui améliore un prompt ?',
        'Préciser le contexte et le format attendu',
        ['Écrire le moins possible', 'Tout mettre en majuscules'],
        'Le modèle ne connaît que ce qu’on lui donne.',
      ],
      [
        'Que faire des données confidentielles ?',
        'Ne pas les saisir dans un outil non autorisé',
        ['Les coller pour gagner du temps', 'Les publier'],
        'Elles peuvent être conservées par le service.',
      ],
    ],
  },
  {
    domain: 'datascience',
    level: 'BEGINNER',
    title: 'IA pour la Data et le Développement Web',
    subtitle:
      'L’IA comme assistant pour coder, analyser des données et enrichir une application web',
    prerequisites:
      'Avoir suivi le module Développement Web ou Data Analyst (ou niveau équivalent).',
    objective:
      'Utiliser l’IA comme assistant pour coder plus vite, analyser des données et intégrer l’IA dans une application web.',
    outcomes: [
      'Utiliser des assistants de code pour écrire, expliquer et déboguer du code',
      'Générer des requêtes SQL et des analyses de données avec l’IA',
      'Automatiser des tâches data (nettoyage, rapports) avec l’IA',
      'Intégrer une API de modèle de langage dans une application web (chatbot)',
      'Découvrir RAG et agents IA',
    ],
    themes: [
      [
        'Assistants de code',
        6,
        ['GitHub Copilot, Claude Code, Cursor', 'Bonnes pratiques et limites'],
      ],
      [
        'IA et développement web',
        6,
        ['Générer des interfaces, composants et API', 'Déboguer', 'Écrire des tests'],
      ],
      [
        'IA pour SQL et l’analyse de données',
        6,
        ['Text-to-SQL', 'Copilot dans Excel/Power BI', 'Analyse de fichiers par IA'],
      ],
      [
        'Intégrer une API LLM dans une application',
        6,
        ['Clé API', 'Requêtes', 'Chatbot web simple', 'Gestion des coûts'],
      ],
      [
        'Initiation au RAG et aux agents',
        2,
        ['Documents + IA', 'Base vectorielle', 'Notion d’agent'],
      ],
      ['Projet', 4, ['Application web ou tableau de bord enrichi par l’IA']],
    ],
    tools: [
      'GitHub Copilot',
      'Claude Code',
      'Cursor',
      'API OpenAI/Anthropic',
      'Python',
      'JavaScript',
      'Excel/Power BI Copilot',
    ],
    deliverable: 'Application ou analyse intégrant l’IA, présentée devant le formateur.',
    quiz: [
      [
        'Que faire d’un code proposé par un assistant ?',
        'Le relire et le tester',
        ['Le publier directement', 'Supprimer les tests'],
        'La responsabilité du code reste humaine.',
      ],
      [
        'Où conserver une clé d’API ?',
        'Côté serveur, hors du dépôt de code',
        ['Dans le JavaScript du navigateur', 'Dans le fichier README'],
        'Tout ce qui est envoyé au navigateur est public.',
      ],
      [
        'À quoi sert le RAG ?',
        'Fournir au modèle des documents pertinents',
        ['Réduire la taille des images', 'Chiffrer la base'],
        'Les passages retrouvés accompagnent la question.',
      ],
    ],
  },
];
