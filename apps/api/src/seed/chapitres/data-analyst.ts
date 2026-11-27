import type { DomainChapters } from '../format.js';

export const analyst: DomainChapters = {
  BEGINNER: [
    [
      'Excel permet de nettoyer, calculer et résumer des données sans programmer.',
      [
        'Une ligne par observation, une colonne par variable, sans cellules fusionnées.',
        'RECHERCHEV ou RECHERCHEX rapproche deux tableaux grâce à un identifiant.',
        'Un tableau croisé dynamique agrège par catégorie en quelques clics.',
        'Power Query répète automatiquement les étapes de nettoyage.',
      ],
      `Retrouver le prix d’un produit puis totaliser par ville :

~~~text
=RECHERCHEX([@Code]; Produits[Code]; Produits[Prix]; "Inconnu")
=SOMME.SI.ENS(Ventes[Montant]; Ventes[Ville]; "Toamasina")
~~~`,
      'Sur un fichier de ventes, créez un tableau croisé par mois et par ville, puis un graphique.',
      [
        [
          'Quel outil résume un grand tableau par catégories ?',
          'Le tableau croisé dynamique',
          ['La fusion de cellules', 'La correction orthographique'],
          'Il agrège sans écrire de formule.',
        ],
        [
          'Que fait RECHERCHEX ?',
          'Retrouve une valeur correspondante dans un autre tableau',
          ['Trie le classeur', 'Supprime les doublons'],
          'Elle s’appuie sur une clé commune.',
        ],
      ],
    ],
    [
      'SQL interroge directement la base : on décrit le résultat voulu.',
      [
        'SELECT choisit les colonnes, WHERE filtre les lignes.',
        'GROUP BY regroupe pour compter ou additionner ; HAVING filtre les groupes.',
        'Une jointure relie deux tables par une clé.',
        'Une sous-requête prépare un résultat intermédiaire.',
      ],
      `Chiffre d’affaires par ville, au-delà d’un million :

~~~sql
SELECT c.ville, SUM(v.montant) AS total
FROM ventes v
JOIN clients c ON c.id = v.client_id
GROUP BY c.ville
HAVING SUM(v.montant) > 1000000
ORDER BY total DESC;
~~~`,
      'Listez les dix meilleurs clients et ceux qui n’ont jamais acheté.',
      [
        [
          'Quelle clause filtre après regroupement ?',
          'HAVING',
          ['WHERE', 'ORDER BY'],
          'WHERE agit avant le regroupement.',
        ],
        [
          'Quelle jointure garde les clients sans vente ?',
          'LEFT JOIN depuis les clients',
          ['INNER JOIN', 'Aucune ne le permet'],
          'Les lignes de gauche sont toutes conservées.',
        ],
      ],
    ],
    [
      'Power BI transforme des données en tableau de bord interactif.',
      [
        'On importe puis on relie les tables dans le modèle.',
        'Une mesure DAX se calcule selon les filtres appliqués.',
        'Chaque visuel répond à une question précise.',
        'La publication partage le rapport avec l’équipe.',
      ],
      `~~~text
Chiffre d'affaires = SUM(Ventes[Montant])
Panier moyen = DIVIDE([Chiffre d'affaires], DISTINCTCOUNT(Ventes[CommandeID]))
~~~

DIVIDE évite l’erreur quand le dénominateur vaut zéro.`,
      'Construisez une page avec trois indicateurs, une courbe mensuelle et un filtre par ville.',
      [
        [
          'Quel langage écrit les mesures Power BI ?',
          'DAX',
          ['HTML', 'CSS'],
          'DAX calcule sur le modèle de données.',
        ],
        [
          'Pourquoi utiliser DIVIDE ?',
          'Gérer proprement une division par zéro',
          ['Colorer le résultat', 'Importer un fichier'],
          'La fonction renvoie vide au lieu d’une erreur.',
        ],
      ],
    ],
    [
      'Talend prépare les données par un enchaînement visuel de composants.',
      [
        'Un job lit des sources, transforme, puis écrit une destination.',
        'tMap rapproche, filtre et calcule des colonnes.',
        'Les lignes rejetées sont conservées pour être corrigées.',
      ],
      `Job type : \`tFileInputDelimited\` (clients.csv) → \`tMap\` (mettre les villes en majuscules, écarter les e-mails vides) → \`tFileOutputDelimited\` (clients_propres.csv), avec une sortie « rejets ».`,
      'Créez un job qui supprime les doublons d’un fichier clients.',
      [
        [
          'Quel composant transforme et rapproche les données ?',
          'tMap',
          ['tLogRow', 'tFileDelete'],
          'tMap est au cœur de la transformation.',
        ],
        [
          'Que faire des lignes rejetées ?',
          'Les conserver pour analyse',
          ['Les ignorer sans trace', 'Les inventer à nouveau'],
          'Elles révèlent des problèmes de qualité.',
        ],
      ],
    ],
    [
      'Raconter les données, c’est passer du chiffre à une décision.',
      [
        'Partir de la question posée par le public.',
        'Montrer peu de graphiques, bien titrés.',
        'Distinguer le constat, l’explication et la recommandation.',
      ],
      `Titre faible : « Ventes par mois ». Titre utile : « Les ventes de mars chutent de 18 % : la rupture de stock à Antsirabe l’explique en grande partie ».`,
      'Mini-projet : analysez un jeu de données réel et présentez trois recommandations en cinq minutes.',
      [
        [
          'Quel graphique montre une évolution ?',
          'Une courbe',
          ['Un camembert', 'Un tableau sans ordre'],
          'La courbe suit le temps.',
        ],
        [
          'Par quoi terminer une présentation ?',
          'Une recommandation',
          ['La liste des formules', 'Un fichier brut'],
          'Le public attend une décision à prendre.',
        ],
      ],
    ],
  ],
  INTERMEDIATE: [
    [
      'Les CTE et fonctions de fenêtre rendent les analyses complexes lisibles.',
      [
        'Une CTE (WITH) nomme une étape intermédiaire.',
        'Une fonction de fenêtre calcule sans réduire le nombre de lignes.',
        'PARTITION BY définit le groupe, ORDER BY l’ordre.',
        'Une cohorte suit des clients arrivés à la même période.',
      ],
      `~~~sql
WITH mensuel AS (
  SELECT date_trunc('month', date_vente) AS mois, SUM(montant) AS total
  FROM ventes GROUP BY 1
)
SELECT mois, total,
       total - LAG(total) OVER (ORDER BY mois) AS evolution
FROM mensuel;
~~~`,
      'Classez les produits par ville avec RANK et gardez les trois premiers.',
      [
        [
          'Que fait LAG ?',
          'Lit la valeur d’une ligne précédente',
          ['Supprime une ligne', 'Ralentit la requête exprès'],
          'Pratique pour comparer deux périodes.',
        ],
        [
          'Une fonction de fenêtre réduit-elle les lignes ?',
          'Non',
          ['Oui, comme GROUP BY', 'Oui, de moitié'],
          'Chaque ligne reçoit son résultat.',
        ],
      ],
    ],
    [
      'Power Query enregistre les étapes de préparation et les rejoue à chaque actualisation.',
      [
        'Fusionner rapproche des tables ; ajouter les empile.',
        'Un paramètre évite de modifier chaque étape à la main.',
        'Le langage M décrit les transformations.',
        'Typer les colonnes tôt évite les erreurs de calcul.',
      ],
      `~~~text
let
  Source = Csv.Document(File.Contents(CheminVentes), [Delimiter=";"]),
  Entetes = Table.PromoteHeaders(Source),
  Types = Table.TransformColumnTypes(Entetes, {{"Montant", type number}})
in
  Types
~~~`,
      'Combinez tous les fichiers mensuels d’un dossier en une seule table.',
      [
        [
          'Quelle opération empile deux tables de même structure ?',
          'Ajouter',
          ['Fusionner', 'Pivoter'],
          'Fusionner correspond à une jointure.',
        ],
        [
          'À quoi sert un paramètre ?',
          'Changer une valeur réutilisée sans toucher aux étapes',
          ['Chiffrer le fichier', 'Dessiner un graphique'],
          'Par exemple le chemin d’un dossier.',
        ],
      ],
    ],
    [
      'Un bon modèle rend les mesures simples et exactes.',
      [
        'Étoile : une table de faits entourée de dimensions.',
        'Le contexte de filtre détermine le résultat d’une mesure.',
        'CALCULATE modifie ce contexte.',
        'Une table de dates complète permet l’intelligence temporelle.',
      ],
      `~~~text
Ventes N-1 = CALCULATE([Ventes], SAMEPERIODLASTYEAR(Dates[Date]))
Croissance = DIVIDE([Ventes] - [Ventes N-1], [Ventes N-1])
~~~`,
      'Ajoutez le cumul annuel et la part de chaque produit dans le total.',
      [
        [
          'Que contient une table de dimension ?',
          'Des attributs qui décrivent les faits',
          ['Les montants de vente', 'Des images'],
          'Produit, client, date.',
        ],
        [
          'Que fait CALCULATE ?',
          'Évalue une expression sous un contexte de filtre modifié',
          ['Importe des données', 'Trie un visuel'],
          'C’est la fonction centrale du DAX.',
        ],
      ],
    ],
    [
      'Les statistiques disent ce que l’on peut conclure, et avec quelle prudence.',
      [
        'Médiane et quartiles résistent aux valeurs extrêmes.',
        'Corrélation n’est pas causalité.',
        'Un échantillon doit représenter la population.',
        'Un test A/B compare deux versions avec des groupes tirés au hasard.',
      ],
      `Version A : 120 achats pour 2 000 visiteurs (6,0 %). Version B : 138 pour 2 000 (6,9 %). L’écart paraît favorable, mais un test statistique indique qu’il reste compatible avec le hasard : on prolonge l’essai prévu.`,
      'Décrivez la distribution des montants de commande et repérez les valeurs atypiques.',
      [
        [
          'Comment répartir les visiteurs d’un test A/B ?',
          'Au hasard',
          ['Les meilleurs clients en B', 'Selon l’humeur'],
          'Le hasard équilibre les groupes.',
        ],
        [
          'Deux variables corrélées : conclusion ?',
          'Elles varient ensemble, sans preuve de cause',
          ['L’une cause forcément l’autre', 'Il n’y a aucun lien'],
          'Un troisième facteur est possible.',
        ],
      ],
    ],
    [
      'Partager un rapport impose de choisir les visuels et de protéger les données.',
      [
        'La barre compare, la courbe montre l’évolution.',
        'La sécurité au niveau des lignes limite ce que chacun voit.',
        'Un espace de travail organise les publications.',
      ],
      `~~~text
[Region] IN SELECTCOLUMNS(
  FILTER(Acces, Acces[Email] = USERPRINCIPALNAME()), "r", Acces[Region])
~~~

Chaque responsable ne voit que sa région.`,
      'Définissez deux rôles et vérifiez-les avec « Afficher en tant que ».',
      [
        [
          'Que limite la sécurité au niveau des lignes ?',
          'Les données visibles selon l’utilisateur',
          ['La taille des polices', 'Le nombre de pages'],
          'Le même rapport sert plusieurs publics.',
        ],
        [
          'Quel visuel compare des catégories ?',
          'Un graphique en barres',
          ['Une jauge unique', 'Un nuage de mots'],
          'Les longueurs se comparent facilement.',
        ],
      ],
    ],
    [
      'Le mini-projet livre un modèle fiable et des recommandations.',
      [
        'Définir la question et les indicateurs avant de modéliser.',
        'Vérifier les totaux contre la source.',
        'Documenter chaque mesure.',
      ],
      `Contrôle indispensable : le total des ventes du rapport doit égaler \`SELECT SUM(montant) FROM ventes\` sur la même période.`,
      'Livrez le modèle, un tableau de bord de deux pages et une note de recommandations.',
      [
        [
          'Comment vérifier un indicateur ?',
          'Le comparer à la source',
          ['Le trouver joli', 'Le recalculer au hasard'],
          'Un écart révèle une relation ou un filtre erroné.',
        ],
        [
          'Pourquoi documenter les mesures ?',
          'Pour que chacun les comprenne de la même façon',
          ['Pour alourdir le fichier', 'Pour cacher le calcul'],
          'La définition fait partie du livrable.',
        ],
      ],
    ],
  ],
  ADVANCED: [
    [
      'Python automatise les analyses répétitives et ouvre l’accès aux méthodes avancées.',
      [
        'pandas manipule des tableaux : filtrer, regrouper, joindre.',
        'Des fonctions courtes rendent l’analyse rejouable.',
        'Un rapport se génère à chaque nouvelle donnée.',
      ],
      `~~~python
import pandas as pd

ventes = pd.read_csv("ventes.csv", parse_dates=["date"])
mensuel = (ventes.groupby([ventes["date"].dt.to_period("M"), "ville"])["montant"]
                 .sum().unstack(fill_value=0))
mensuel.to_excel("rapport_mensuel.xlsx")
~~~`,
      'Produisez automatiquement le rapport du mois avec un graphique par ville.',
      [
        [
          'Quelle méthode pandas regroupe les lignes ?',
          'groupby',
          ['sleep', 'print'],
          'Elle précède une agrégation.',
        ],
        [
          'Intérêt d’un script par rapport au copier-coller ?',
          'Il se rejoue à l’identique',
          ['Il supprime les données', 'Il interdit les erreurs'],
          'La méthode est écrite et vérifiable.',
        ],
      ],
    ],
    [
      'Une expérimentation bien conçue permet de dire qu’un changement a causé un effet.',
      [
        'Formuler l’hypothèse et l’indicateur avant de lancer.',
        'Calculer la taille d’échantillon nécessaire.',
        'Ne pas arrêter dès que le résultat plaît.',
        'Surveiller aussi les indicateurs à ne pas dégrader.',
      ],
      `~~~python
from statsmodels.stats.proportion import proportions_ztest
statistique, p = proportions_ztest(count=[240, 290], nobs=[4000, 4000])
~~~

On compare \`p\` au seuil fixé à l’avance, par exemple 0,05.`,
      'Rédigez le protocole d’un test : hypothèse, indicateur, durée, critère de décision.',
      [
        [
          'Quand choisir le critère de décision ?',
          'Avant le début du test',
          ['Après avoir vu les résultats', 'Jamais'],
          'Sinon on choisit ce qui arrange.',
        ],
        [
          'Risque d’un arrêt anticipé répété ?',
          'Davantage de faux positifs',
          ['Des données plus fiables', 'Aucun'],
          'Chaque regard offre une chance au hasard.',
        ],
      ],
    ],
    [
      'Une série temporelle combine tendance, saisonnalité et aléa.',
      [
        'Toujours tracer la série avant de modéliser.',
        'Comparer à une prévision naïve.',
        'Évaluer sur une période future non utilisée.',
        'Donner un intervalle, pas seulement un chiffre.',
      ],
      `~~~python
from statsmodels.tsa.holtwinters import ExponentialSmoothing
apprentissage, test = serie[:-6], serie[-6:]
modele = ExponentialSmoothing(apprentissage, trend="add",
                              seasonal="add", seasonal_periods=12).fit()
erreur = (modele.forecast(6) - test).abs().mean()
~~~`,
      'Comparez ce modèle à « même mois l’an dernier » sur six mois.',
      [
        [
          'Comment découper les données ?',
          'Dans l’ordre du temps',
          ['Au hasard', 'Par ordre alphabétique'],
          'Le futur ne doit pas informer le passé.',
        ],
        [
          'À quoi sert la prévision naïve ?',
          'Vérifier que le modèle apporte un gain',
          ['Remplir le rapport', 'Supprimer la saisonnalité'],
          'Un modèle complexe doit la battre.',
        ],
      ],
    ],
    [
      'Segmenter, c’est agir différemment selon des profils de clients.',
      [
        'RFM : récence, fréquence, montant.',
        'Le clustering regroupe des individus proches après mise à l’échelle.',
        'Un score estime la probabilité d’un événement.',
        'Un segment n’est utile que s’il déclenche une action.',
      ],
      `~~~python
rfm = ventes.groupby("client_id").agg(
    recence=("date", lambda d: (aujourd_hui - d.max()).days),
    frequence=("commande_id", "nunique"),
    montant=("montant", "sum"))
~~~`,
      'Définissez quatre segments RFM et l’action prévue pour chacun.',
      [
        [
          'Que mesure la récence ?',
          'Le temps écoulé depuis le dernier achat',
          ['Le montant total', 'L’âge du client'],
          'Plus elle est faible, plus le client est actif.',
        ],
        [
          'Pourquoi mettre les variables à l’échelle ?',
          'Pour qu’aucune ne domine par son unité',
          ['Pour les effacer', 'Pour les chiffrer'],
          'Un montant écraserait une fréquence.',
        ],
      ],
    ],
    [
      'Une analyse n’a d’effet que si les décideurs la comprennent et s’y fient.',
      [
        'Cadrer la décision à prendre avant l’étude.',
        'Chiffrer l’impact et dire l’incertitude.',
        'Proposer des options et leurs conséquences.',
      ],
      `« En relançant le segment inactif, nous attendons entre 3 et 7 millions d’ariary de ventes supplémentaires par trimestre. L’estimation repose sur un test mené dans une seule ville. »`,
      'Préparez une synthèse d’une page destinée à la direction.',
      [
        [
          'Comment présenter l’incertitude ?',
          'Par une fourchette et ses hypothèses',
          ['En la cachant', 'Par un chiffre au centième'],
          'La confiance vient de la transparence.',
        ],
        [
          'Que cadrer en premier ?',
          'La décision à éclairer',
          ['La palette de couleurs', 'Le nom du fichier'],
          'Elle détermine l’analyse utile.',
        ],
      ],
    ],
    [
      'Le projet applique une méthode prédictive à une question métier.',
      [
        'Partir d’une référence simple.',
        'Évaluer sur des données mises de côté.',
        'Traduire le résultat en actions.',
      ],
      `Question : quels clients risquent de ne plus commander dans les 60 jours ? Référence : « aucun achat depuis 45 jours ». Le modèle n’est retenu que s’il fait mieux.`,
      'Présentez votre étude à un comité : méthode, résultats, limites et plan d’action.',
      [
        [
          'Quand retenir un modèle complexe ?',
          'S’il bat nettement la règle simple',
          ['Toujours', 'S’il est plus long à calculer'],
          'La complexité a un coût.',
        ],
        [
          'Que doit contenir la conclusion ?',
          'Les limites et les actions proposées',
          ['Le code seul', 'Les données brutes'],
          'Le comité doit pouvoir décider.',
        ],
      ],
    ],
  ],
  EXPERT: [
    [
      'Des indicateurs reliés entre eux montrent comment les actions servent le but.',
      [
        'Un arbre de métriques décompose le résultat principal.',
        'Chaque indicateur a un responsable et une définition.',
        'Un indicateur de garde-fou évite les effets pervers.',
      ],
      `Revenu = clients actifs × commandes par client × panier moyen. Garde-fou : taux de réclamation.`,
      'Construisez l’arbre de métriques d’un service et désignez deux garde-fous.',
      [
        [
          'À quoi sert un indicateur de garde-fou ?',
          'Surveiller ce qu’un objectif pourrait dégrader',
          ['Décorer le rapport', 'Remplacer l’objectif'],
          'Il limite l’optimisation aveugle.',
        ],
        [
          'Que montre un arbre de métriques ?',
          'Les leviers qui composent le résultat',
          ['La structure des dossiers', 'L’organigramme seul'],
          'Il relie les actions au but.',
        ],
      ],
    ],
    [
      'Quand l’expérience est impossible, des méthodes quasi expérimentales estiment un effet.',
      [
        'Un facteur de confusion crée un lien trompeur.',
        'La différence de différences compare les évolutions de deux groupes.',
        'L’appariement rapproche des individus semblables.',
        'Chaque méthode repose sur des hypothèses à défendre.',
      ],
      `Ville traitée : ventes de 100 à 130. Ville témoin : de 80 à 90. Effet estimé : (130 − 100) − (90 − 80) = 20, si les deux villes auraient évolué parallèlement sans l’action.`,
      'Identifiez les facteurs de confusion d’une campagne et choisissez une méthode.',
      [
        [
          'Hypothèse clé de la différence de différences ?',
          'Des tendances parallèles sans traitement',
          ['Des groupes identiques en taille', 'Aucune'],
          'Elle se discute avec les données antérieures.',
        ],
        [
          'Que vise l’appariement ?',
          'Comparer des individus semblables',
          ['Supprimer les témoins', 'Augmenter les prix'],
          'Il réduit les différences observables.',
        ],
      ],
    ],
    [
      'Une couche sémantique définit les indicateurs une fois pour tous les outils.',
      [
        'Les définitions sont versionnées comme du code.',
        'Les modèles réutilisables évitent les calculs divergents.',
        'Le libre-service s’appuie sur ces définitions validées.',
      ],
      `~~~yaml
metrics:
  - name: panier_moyen
    description: Chiffre d'affaires divisé par le nombre de commandes payées
    type: ratio
    numerator: chiffre_affaires
    denominator: commandes_payees
~~~`,
      'Définissez cinq indicateurs partagés et leurs règles d’exclusion.',
      [
        [
          'Quel problème résout une couche sémantique ?',
          'Des chiffres différents pour un même indicateur',
          ['La lenteur du réseau', 'Les pannes d’écran'],
          'La définition est unique.',
        ],
        [
          'Pourquoi versionner les définitions ?',
          'Suivre et relire leurs changements',
          ['Les rendre secrètes', 'Les dupliquer'],
          'Un changement de calcul doit être visible.',
        ],
      ],
    ],
    [
      'La gouvernance fixe qui répond de la qualité et de l’usage des données.',
      [
        'Un propriétaire par jeu de données.',
        'Des contrôles de qualité mesurés.',
        'Les données personnelles sont minimisées et protégées.',
      ],
      `Table \`clients\` : propriétaire « service commercial », 99 % d’e-mails valides attendus, accès limité, suppression après trois ans d’inactivité.`,
      'Rédigez la fiche de gouvernance d’une table sensible.',
      [
        [
          'Qu’est-ce que la minimisation ?',
          'Ne collecter que les données nécessaires',
          ['Réduire la police', 'Compresser les fichiers'],
          'Ce qui n’est pas collecté ne fuit pas.',
        ],
        [
          'Rôle d’un propriétaire de données ?',
          'Répondre de leur qualité et de leur usage',
          ['Les supprimer au hasard', 'Écrire tout le code'],
          'La responsabilité est identifiée.',
        ],
      ],
    ],
    [
      'Diriger l’analyse, c’est choisir les questions qui comptent.',
      [
        'Prioriser selon l’impact et l’effort.',
        'Mesurer les décisions changées, pas les rapports produits.',
        'Faire progresser l’équipe par la relecture.',
      ],
      `Grille de priorisation : impact attendu (1 à 5) × probabilité d’agir (1 à 5) ÷ effort (1 à 5).`,
      'Classez dix demandes avec cette grille et expliquez les trois premières.',
      [
        [
          'Comment mesurer l’impact d’une équipe ?',
          'Aux décisions et résultats influencés',
          ['Au nombre de graphiques', 'Aux heures de réunion'],
          'Un rapport non utilisé n’apporte rien.',
        ],
        [
          'Pourquoi la relecture entre pairs ?',
          'Fiabiliser et transmettre les méthodes',
          ['Ralentir par principe', 'Désigner des coupables'],
          'Elle améliore qualité et compétences.',
        ],
      ],
    ],
    [
      'L’étude de cas construit une feuille de route analytique.',
      [
        'Diagnostiquer les usages actuels.',
        'Fixer des étapes livrables et mesurables.',
        'Prévoir adoption et formation.',
      ],
      `Trimestre 1 : définitions communes des indicateurs. Trimestre 2 : tableaux de bord fiabilisés. Trimestre 3 : premières expérimentations.`,
      'Présentez votre feuille de route, son budget et ses critères de réussite.',
      [
        [
          'Que prévoir au-delà des outils ?',
          'L’adoption par les équipes',
          ['La couleur des serveurs', 'Rien'],
          'Un outil non utilisé échoue.',
        ],
        [
          'Comment découper la feuille de route ?',
          'En étapes livrables et mesurables',
          ['En une seule livraison finale', 'Sans échéance'],
          'On corrige la trajectoire au fil de l’eau.',
        ],
      ],
    ],
  ],
};
