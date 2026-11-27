import type { DomainChapters } from '../format.js';

export const datascience: DomainChapters = {
  BEGINNER: [
    [
      'Un assistant de code propose, explique et corrige ; la personne qui développe reste responsable.',
      [
        'GitHub Copilot, Claude Code et Cursor travaillent dans l’éditeur ou le terminal.',
        'Donner le contexte : fichiers, erreur, résultat attendu.',
        'Relire et tester chaque proposition.',
        'Ne jamais partager de secrets.',
      ],
      `Demande efficace : « Cette fonction renvoie NaN quand la liste est vide. Voici le test qui échoue. Corrige sans changer sa signature. »`,
      'Faites corriger un bogue puis expliquez la correction avec vos mots.',
      [
        [
          'Qui répond du code proposé ?',
          'La personne qui l’intègre',
          ['L’assistant seul', 'Personne'],
          'Il faut comprendre et tester.',
        ],
        [
          'Qu’aide le plus l’assistant ?',
          'L’erreur exacte et le résultat attendu',
          ['Un message vague', 'Une capture sans texte'],
          'Le contexte guide la solution.',
        ],
      ],
    ],
    [
      'L’IA accélère l’interface, l’API et les tests quand la demande est précise.',
      [
        'Décrire les composants, les données et les règles.',
        'Avancer par petites étapes vérifiables.',
        'Demander des tests, dont les cas d’erreur.',
        'Vérifier la sécurité : validation et droits.',
      ],
      `~~~text
Crée un formulaire React « nouveau produit » avec les champs nom et prix.
Refuse un prix négatif, affiche l'erreur sous le champ,
et écris un test qui couvre ce refus.
~~~`,
      'Générez une route d’API puis vérifiez qu’elle refuse un utilisateur non autorisé.',
      [
        [
          'Pourquoi de petites étapes ?',
          'Vérifier chaque résultat',
          ['Écrire moins de tests', 'Ralentir exprès'],
          'Une erreur se repère plus vite.',
        ],
        [
          'Que vérifier dans une API générée ?',
          'La validation et les droits',
          ['La longueur des commentaires', 'Rien'],
          'Ces oublis créent des failles.',
        ],
      ],
    ],
    [
      'L’IA traduit une question en SQL, à condition de connaître le schéma et de contrôler le résultat.',
      [
        'Fournir les tables et le sens des colonnes.',
        'Relire les jointures et les filtres.',
        'Utiliser un accès en lecture seule.',
        'Recouper un total avec une autre méthode.',
      ],
      `~~~text
Tables : ventes(id, client_id, montant, date), clients(id, ville).
Question : montant total par ville en octobre 2026.
Donne la requête PostgreSQL et explique chaque jointure.
~~~`,
      'Vérifiez la requête proposée sur dix lignes calculées à la main.',
      [
        [
          'Quel accès donner pour du text-to-SQL ?',
          'En lecture seule',
          ['Administrateur', 'Suppression comprise'],
          'Une requête erronée ne doit rien détruire.',
        ],
        [
          'Comment contrôler un résultat ?',
          'Le recouper sur un petit échantillon',
          ['Le croire', 'Le reformuler'],
          'Une jointure erronée gonfle les totaux.',
        ],
      ],
    ],
    [
      'Intégrer un modèle de langage consiste à appeler son API depuis le serveur.',
      [
        'La clé reste côté serveur.',
        'Le navigateur envoie la question à votre API.',
        'On limite la longueur et le nombre de demandes.',
        'Le coût dépend du volume de texte échangé.',
      ],
      `~~~js
app.post('/api/chat', async (req, res) => {
  const question = String(req.body.question).slice(0, 500);
  const texte = await appelerModele(question); // la clé vient de process.env
  res.json({ reponse: texte });
});
~~~`,
      'Réalisez un chatbot qui répond sur les horaires et limite les abus.',
      [
        [
          'Où placer la clé d’API ?',
          'Sur le serveur',
          ['Dans le JavaScript du navigateur', 'Dans l’adresse de la page'],
          'Le navigateur est public.',
        ],
        [
          'Pourquoi limiter les demandes ?',
          'Maîtriser les abus et les coûts',
          ['Empêcher tout usage', 'Colorer les réponses'],
          'Chaque appel a un prix.',
        ],
      ],
    ],
    [
      'Le RAG ajoute vos documents à la question ; un agent peut en plus utiliser des outils.',
      [
        'Les documents sont découpés et indexés.',
        'Une base vectorielle retrouve les passages proches du sens de la question.',
        'Un agent enchaîne des actions pour atteindre un but.',
      ],
      `Question « Quel est le délai de remboursement ? » → recherche du passage dans le règlement → réponse citant ce passage.`,
      'Indexez trois documents et observez les passages retrouvés.',
      [
        [
          'Que retrouve une base vectorielle ?',
          'Des passages proches par le sens',
          ['Seulement le mot exact', 'Des images floues'],
          'Elle compare des vecteurs.',
        ],
        [
          'Qu’est-ce qui distingue un agent ?',
          'Il peut utiliser des outils en plusieurs étapes',
          ['Il ne répond jamais', 'Il remplace la base'],
          'Il agit, pas seulement répond.',
        ],
      ],
    ],
    [
      'Le projet intègre l’IA là où elle apporte un gain vérifiable.',
      [
        'Choisir un besoin web ou data.',
        'Prévoir le contrôle des réponses.',
        'Montrer ce que l’IA a produit et ce que vous avez corrigé.',
      ],
      `Exemple : un tableau de bord qui résume en trois phrases les ventes de la semaine, avec les chiffres calculés par SQL et non par le modèle.`,
      'Présentez votre application et deux limites que vous avez traitées.',
      [
        [
          'Qui doit calculer les chiffres d’un résumé ?',
          'Le code ou la base, vérifiables',
          ['Le modèle de tête', 'Personne'],
          'Le modèle rédige à partir de chiffres exacts.',
        ],
        [
          'Que montrer au formateur ?',
          'Vos vérifications et corrections',
          ['Seulement le résultat', 'La clé d’API'],
          'La démarche compte.',
        ],
      ],
    ],
  ],
  INTERMEDIATE: [
    [
      'Explorer les données révèle leurs problèmes avant tout modèle.',
      [
        'Examiner types, valeurs manquantes et doublons.',
        'Visualiser les distributions.',
        'Encoder les variables catégorielles.',
      ],
      `~~~python
df = pd.read_csv("clients.csv")
df.info()
print(df.isna().mean().sort_values(ascending=False))
df["age"].hist(bins=30)
df = pd.get_dummies(df, columns=["ville"])
~~~`,
      'Rédigez cinq constats sur un jeu de données et ce que vous en faites.',
      [
        [
          'Que montre isna().mean() ?',
          'La part de valeurs manquantes par colonne',
          ['La moyenne des âges', 'Le nombre de fichiers'],
          'Chaque booléen compte pour 0 ou 1.',
        ],
        [
          'Pourquoi encoder les catégories ?',
          'Les modèles attendent des nombres',
          ['Pour les masquer', 'Pour doubler les lignes'],
          'Le texte est converti en variables.',
        ],
      ],
    ],
    [
      'La régression prédit une valeur numérique.',
      [
        'Un modèle linéaire additionne les effets pondérés.',
        'MAE et RMSE mesurent l’erreur.',
        'La régularisation limite le surapprentissage.',
      ],
      `~~~python
from sklearn.linear_model import Ridge
from sklearn.metrics import mean_absolute_error

modele = Ridge(alpha=1.0).fit(X_train, y_train)
print(mean_absolute_error(y_test, modele.predict(X_test)))
~~~`,
      'Comparez l’erreur à celle d’une prédiction « moyenne pour tous ».',
      [
        [
          'Que prédit une régression ?',
          'Une valeur numérique',
          ['Une couleur uniquement', 'Un nom de fichier'],
          'Par exemple un prix.',
        ],
        [
          'Rôle de la régularisation ?',
          'Limiter des coefficients excessifs',
          ['Supprimer les données', 'Accélérer le réseau'],
          'Elle améliore la généralisation.',
        ],
      ],
    ],
    [
      'La classification attribue une catégorie, souvent avec une probabilité.',
      [
        'La régression logistique sert de référence.',
        'Les forêts aléatoires combinent de nombreux arbres.',
        'Précision et rappel répondent à des questions différentes.',
        'Le seuil de décision dépend du coût des erreurs.',
      ],
      `~~~python
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import classification_report

foret = RandomForestClassifier(random_state=0).fit(X_train, y_train)
print(classification_report(y_test, foret.predict(X_test)))
~~~`,
      'Choisissez le seuil adapté à une détection de fraude et justifiez-le.',
      [
        [
          'Que mesure le rappel ?',
          'La part des positifs retrouvés',
          ['La vitesse du modèle', 'La part de manquants'],
          'Il compte les cas non manqués.',
        ],
        [
          'Quelle métrique trompe sur des classes très déséquilibrées ?',
          'L’exactitude',
          ['Le rappel', 'La précision'],
          'Prédire la majorité suffit à paraître bon.',
        ],
      ],
    ],
    [
      'La validation estime honnêtement la performance sur des données nouvelles.',
      [
        'La validation croisée moyenne plusieurs découpages.',
        'Un pipeline applique les mêmes préparations sans fuite.',
        'Les hyperparamètres se règlent hors du jeu de test.',
      ],
      `~~~python
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.model_selection import cross_val_score

chaine = make_pipeline(StandardScaler(), LogisticRegression())
print(cross_val_score(chaine, X_train, y_train, cv=5).mean())
~~~`,
      'Repérez une fuite de données dans un script et corrigez-la.',
      [
        [
          'Qu’est-ce qu’une fuite de données ?',
          'Une information du test utilisée à l’entraînement',
          ['Un disque plein', 'Un fichier perdu'],
          'Les scores deviennent trop beaux.',
        ],
        [
          'Pourquoi un pipeline ?',
          'Préparer chaque découpage sans fuite',
          ['Éviter les modèles', 'Supprimer la validation'],
          'La préparation est apprise sur le bon sous-ensemble.',
        ],
      ],
    ],
    [
      'Un modèle utile s’explique et se contrôle.',
      [
        'L’importance par permutation mesure l’effet d’une variable.',
        'Comparer les erreurs entre groupes révèle des biais.',
        'Expliquer sans confondre association et cause.',
      ],
      `~~~python
from sklearn.inspection import permutation_importance
res = permutation_importance(foret, X_test, y_test, n_repeats=10, random_state=0)
~~~`,
      'Comparez le rappel par ville et commentez les écarts.',
      [
        [
          'Une variable importante est-elle une cause ?',
          'Pas forcément',
          ['Oui toujours', 'Seulement si elle est numérique'],
          'Le modèle exploite des associations.',
        ],
        [
          'Comment détecter un biais ?',
          'Comparer les erreurs par groupe',
          ['Regarder le score global seul', 'Supprimer le test'],
          'Un bon score global peut cacher des écarts.',
        ],
      ],
    ],
    [
      'Le mini-projet produit un modèle reproductible et expliqué.',
      [
        'Question, référence simple, modèle, évaluation.',
        'Graine aléatoire et versions notées.',
        'Synthèse compréhensible par un non-spécialiste.',
      ],
      `Plan du notebook : question, données, référence, modèles comparés, évaluation finale unique sur le jeu de test, limites.`,
      'Livrez le notebook et une page de synthèse.',
      [
        [
          'Combien de fois utiliser le jeu de test ?',
          'Une fois, à la fin',
          ['À chaque réglage', 'Jamais'],
          'Sinon on s’y adapte.',
        ],
        [
          'Que garantit une graine aléatoire ?',
          'Des résultats reproductibles',
          ['Un meilleur score', 'Des données propres'],
          'Les tirages sont identiques.',
        ],
      ],
    ],
  ],
  ADVANCED: [
    [
      'Un réseau de neurones apprend en corrigeant ses poids à partir de l’erreur.',
      [
        'Des couches enchaînent transformations et activations.',
        'La rétropropagation calcule les gradients.',
        'L’optimiseur met à jour les poids.',
        'Dropout et arrêt anticipé limitent le surapprentissage.',
      ],
      `~~~python
for lot, cible in chargeur:
    optimiseur.zero_grad()
    perte = critere(modele(lot), cible)
    perte.backward()
    optimiseur.step()
~~~`,
      'Entraînez un petit réseau et tracez les pertes d’apprentissage et de validation.',
      [
        [
          'Que fait backward() ?',
          'Calcule les gradients',
          ['Inverse les données', 'Sauvegarde le modèle'],
          'C’est la rétropropagation.',
        ],
        [
          'Pourquoi zero_grad() ?',
          'Les gradients s’accumulent sinon',
          ['Pour effacer le modèle', 'Pour changer de GPU'],
          'Chaque lot repart de zéro.',
        ],
      ],
    ],
    [
      'Les réseaux convolutifs reconnaissent des motifs dans les images.',
      [
        'Les convolutions partagent les mêmes filtres sur toute l’image.',
        'L’augmentation crée des variantes réalistes.',
        'Le transfert d’apprentissage réutilise un modèle pré-entraîné.',
      ],
      `~~~python
modele = torchvision.models.resnet18(weights="DEFAULT")
for p in modele.parameters():
    p.requires_grad = False
modele.fc = torch.nn.Linear(modele.fc.in_features, 3)  # 3 classes
~~~`,
      'Classez trois types de cultures à partir de quelques centaines de photos.',
      [
        [
          'Avantage du transfert d’apprentissage ?',
          'Obtenir de bons résultats avec peu de données',
          ['Éviter toute évaluation', 'Agrandir les images'],
          'Les caractéristiques de base sont déjà apprises.',
        ],
        [
          'Une augmentation doit être…',
          'Réaliste pour la tâche',
          ['Aléatoire sans limite', 'Appliquée au test seulement'],
          'Elle ne doit pas changer la classe.',
        ],
      ],
    ],
    [
      'Les transformeurs relient les mots d’un texte grâce à l’attention.',
      [
        'La tokenisation découpe le texte.',
        'L’attention pondère les éléments pertinents.',
        'Un modèle pré-entraîné s’adapte à une tâche.',
      ],
      `~~~python
from transformers import pipeline
classer = pipeline("text-classification", model=MODELE_MULTILINGUE)
print(classer("La livraison était rapide, merci !"))
~~~`,
      'Évaluez un classifieur d’avis en français sur cinquante exemples annotés.',
      [
        [
          'Que fait l’attention ?',
          'Pondère les mots utiles pour chacun',
          ['Supprime la ponctuation', 'Traduit toujours'],
          'Elle capte les relations dans la phrase.',
        ],
        [
          'Pourquoi évaluer sur vos exemples ?',
          'Le modèle peut mal convenir à votre langue ou domaine',
          ['Pour l’entraîner à zéro', 'C’est inutile'],
          'La performance dépend des données.',
        ],
      ],
    ],
    [
      'Diagnostiquer un entraînement oriente les corrections.',
      [
        'Perte élevée partout : sous-apprentissage.',
        'Écart croissant avec la validation : surapprentissage.',
        'Examiner les erreurs une à une.',
        'Un suivi d’expériences compare les essais.',
      ],
      `~~~python
import mlflow
with mlflow.start_run():
    mlflow.log_param("lr", 3e-4)
    mlflow.log_metric("val_f1", f1)
~~~`,
      'Classez vingt erreurs par cause et proposez une action pour la principale.',
      [
        [
          'Perte d’apprentissage et de validation élevées ?',
          'Sous-apprentissage',
          ['Surapprentissage', 'Succès'],
          'Le modèle n’apprend pas assez.',
        ],
        [
          'Intérêt du suivi d’expériences ?',
          'Retrouver et comparer les réglages',
          ['Effacer les essais', 'Ralentir'],
          'Chaque résultat reste associé à ses paramètres.',
        ],
      ],
    ],
    [
      'Le calcul sur GPU se gère comme une ressource coûteuse.',
      [
        'Déplacer modèle et données sur le même appareil.',
        'La taille de lot dépend de la mémoire.',
        'La précision mixte accélère l’entraînement.',
        'Arrêter les machines inutilisées.',
      ],
      `~~~python
appareil = "cuda" if torch.cuda.is_available() else "cpu"
modele.to(appareil)
lot, cible = lot.to(appareil), cible.to(appareil)
~~~`,
      'Mesurez le temps par époque avec deux tailles de lot.',
      [
        [
          'Que faire en cas de mémoire GPU saturée ?',
          'Réduire la taille de lot',
          ['Ajouter des couches', 'Désactiver l’écran'],
          'Moins d’exemples occupent moins de mémoire.',
        ],
        [
          'Pourquoi éteindre une machine louée ?',
          'Elle est facturée au temps',
          ['Pour perdre le modèle', 'C’est inutile'],
          'Le coût court tant qu’elle tourne.',
        ],
      ],
    ],
    [
      'Le projet entraîne et évalue un modèle de vision ou de texte.',
      [
        'Partir d’un modèle pré-entraîné.',
        'Comparer à une référence simple.',
        'Analyser les erreurs et les limites.',
      ],
      `Rapport attendu : données, protocole, courbes, métriques sur le test, exemples d’erreurs et conditions d’usage déconseillées.`,
      'Livrez le modèle et son rapport d’évaluation.',
      [
        [
          'Que doit mentionner le rapport ?',
          'Les limites et cas d’échec',
          ['Seulement les réussites', 'Le prix du clavier'],
          'L’usage responsable en dépend.',
        ],
        [
          'Pourquoi une référence simple ?',
          'Mesurer l’apport réel du réseau',
          ['Remplacer le test', 'Allonger le rapport'],
          'La complexité doit se justifier.',
        ],
      ],
    ],
  ],
  EXPERT: [
    [
      'Un modèle reproductible se reconstruit à partir de versions connues.',
      [
        'Versionner code, données et paramètres.',
        'Figer l’environnement d’exécution.',
        'Un registre suit les versions de modèles.',
      ],
      `Fiche d’un modèle : commit du code, empreinte du jeu de données, dépendances figées, métriques et auteur.`,
      'Reconstruisez un ancien modèle et vérifiez ses métriques.',
      [
        [
          'Que versionner ?',
          'Code, données et paramètres',
          ['Le code seul', 'Les graphiques seuls'],
          'Les trois déterminent le modèle.',
        ],
        [
          'Rôle d’un registre de modèles ?',
          'Suivre les versions et leur statut',
          ['Stocker les mots de passe', 'Entraîner seul'],
          'On sait lequel est en service.',
        ],
      ],
    ],
    [
      'Le mode de service dépend de l’urgence de la prédiction.',
      [
        'Une API pour une réponse immédiate, un traitement par lots sinon.',
        'Le conteneur emballe le modèle et ses dépendances.',
        'Un déploiement progressif limite les risques.',
      ],
      `~~~python
@app.post("/predire")
def predire(client: Client):
    return {"risque": float(modele.predict_proba([client.vecteur()])[0, 1])}
~~~`,
      'Exposez un modèle, validez ses entrées et mesurez la latence.',
      [
        [
          'Quand préférer le traitement par lots ?',
          'Quand la réponse peut attendre',
          ['Pour un paiement en direct', 'Jamais'],
          'Il est plus simple et moins coûteux.',
        ],
        [
          'Que fait un déploiement progressif ?',
          'Envoie d’abord une petite part du trafic',
          ['Remplace tout d’un coup', 'Supprime l’ancien modèle'],
          'On compare avant d’élargir.',
        ],
      ],
    ],
    [
      'Un modèle en service se dégrade quand le monde change.',
      [
        'Surveiller la distribution des entrées.',
        'Mesurer la performance quand la vérité arrive.',
        'Suivre l’indicateur métier.',
        'Alerter avec un seuil et un responsable.',
      ],
      `L’âge moyen des clients passe de 41 à 29 ans après une campagne : la dérive des entrées signale qu’il faut vérifier la qualité des scores.`,
      'Définissez trois alertes de dérive et la réaction associée.',
      [
        [
          'Qu’est-ce que la dérive des données ?',
          'Un changement de distribution des entrées',
          ['Une panne réseau', 'Un tri'],
          'Le modèle sort de son terrain connu.',
        ],
        [
          'Pourquoi suivre l’indicateur métier ?',
          'La finalité peut se dégrader malgré de bonnes métriques techniques',
          ['Pour le décor', 'C’est interdit'],
          'Le modèle sert un objectif.',
        ],
      ],
    ],
    [
      'L’automatisation réentraîne sous contrôle, jamais à l’aveugle.',
      [
        'Un pipeline enchaîne données, entraînement et évaluation.',
        'Le nouveau modèle doit battre l’actuel pour être promu.',
        'Le retour arrière reste possible à tout moment.',
      ],
      `~~~python
if score_nouveau >= score_actuel + MARGE and controles_donnees_ok:
    registre.promouvoir(nouveau)
~~~`,
      'Écrivez les conditions de promotion d’un modèle et testez un refus.',
      [
        [
          'Quand promouvoir un modèle ?',
          'S’il passe les contrôles et fait mieux',
          ['Dès qu’il est entraîné', 'Au hasard'],
          'La promotion est conditionnelle.',
        ],
        [
          'Pourquoi garder l’ancien modèle ?',
          'Revenir en arrière rapidement',
          ['Doubler les coûts sans raison', 'L’oublier'],
          'Un incident impose un repli.',
        ],
      ],
    ],
    [
      'Déployer un modèle engage une responsabilité envers les personnes concernées.',
      [
        'Évaluer l’équité entre groupes.',
        'Fournir des explications adaptées.',
        'La fiche modèle décrit usage prévu et limites.',
        'Prévoir un recours humain.',
      ],
      `Fiche modèle : objectif, données, performances par groupe, usages interdits, responsable et date de revue.`,
      'Rédigez la fiche modèle d’un score de crédit.',
      [
        [
          'Que contient une fiche modèle ?',
          'Usage prévu, performances et limites',
          ['Le code source complet', 'Les données personnelles'],
          'Elle informe ceux qui l’utilisent.',
        ],
        [
          'Pourquoi un recours humain ?',
          'Corriger une décision erronée ou injuste',
          ['Ralentir par principe', 'Supprimer le modèle'],
          'Les personnes doivent pouvoir contester.',
        ],
      ],
    ],
    [
      'L’étude de cas assemble une chaîne MLOps complète.',
      [
        'De la donnée au service surveillé.',
        'Contrôles avant promotion et retour arrière.',
        'Rôles et procédures documentés.',
      ],
      `Chaîne : ingestion → contrôles → entraînement → évaluation → registre → déploiement progressif → surveillance → réentraînement.`,
      'Démontrez la chaîne, puis provoquez une dérive et appliquez la procédure.',
      [
        [
          'Que vérifier avant la promotion ?',
          'Qualité des données et performances',
          ['La couleur du tableau', 'Rien'],
          'Les deux conditionnent la mise en service.',
        ],
        [
          'Comment prouver que la surveillance fonctionne ?',
          'En provoquant une dérive contrôlée',
          ['En l’affirmant', 'En coupant les alertes'],
          'Seul l’essai le montre.',
        ],
      ],
    ],
  ],
};
