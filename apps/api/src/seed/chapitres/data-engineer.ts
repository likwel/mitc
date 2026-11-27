import type { DomainChapters } from '../format.js';

export const engineer: DomainChapters = {
  BEGINNER: [
    [
      'Le data engineer construit les chemins qui amènent des données fiables à ceux qui les utilisent.',
      [
        'Base opérationnelle pour l’activité, entrepôt pour l’analyse, data lake pour les fichiers bruts.',
        'Linux est le système courant des serveurs de données.',
        'Quelques commandes suffisent pour explorer des fichiers.',
      ],
      `~~~bash
ls -lh donnees/                      # lister les fichiers
head -n 5 donnees/ventes.csv         # voir le début
wc -l donnees/ventes.csv             # compter les lignes
grep "Antananarivo" donnees/ventes.csv | wc -l
~~~`,
      'Comptez les ventes par ville d’un fichier CSV avec `cut`, `sort` et `uniq -c`.',
      [
        [
          'Où stocke-t-on des fichiers bruts de formats variés ?',
          'Dans un data lake',
          ['Dans la mémoire du clavier', 'Dans une feuille imprimée'],
          'Le data lake accepte les données telles quelles.',
        ],
        [
          'Quelle commande affiche le début d’un fichier ?',
          'head',
          ['rm', 'cd'],
          'head montre les premières lignes.',
        ],
      ],
    ],
    [
      'Python est l’outil courant pour lire, nettoyer et transporter des données.',
      [
        'Variables, listes, dictionnaires et fonctions forment la base.',
        'pandas lit les CSV et JSON dans un tableau.',
        'Une API se consulte avec la bibliothèque requests.',
        'Les erreurs réseau se prévoient avec un délai maximal.',
      ],
      `~~~python
import pandas as pd
import requests

reponse = requests.get("https://exemple.mg/api/ventes", timeout=10)
reponse.raise_for_status()
ventes = pd.DataFrame(reponse.json())
ventes = ventes.dropna(subset=["montant"]).drop_duplicates()
ventes.to_csv("ventes_propres.csv", index=False)
~~~`,
      'Chargez un JSON, convertissez les dates et totalisez par jour.',
      [
        [
          'Que fait raise_for_status ?',
          'Signale une réponse HTTP en erreur',
          ['Trie le tableau', 'Ferme l’ordinateur'],
          'On évite de traiter une réponse invalide.',
        ],
        [
          'Quelle structure pandas représente un tableau ?',
          'DataFrame',
          ['Boolean', 'Socket'],
          'Lignes et colonnes nommées.',
        ],
      ],
    ],
    [
      'Un flux ETL extrait des données, les transforme et les charge dans une destination.',
      [
        'Un job Talend enchaîne des composants.',
        'Les connecteurs lisent fichiers et bases.',
        'Les rejets sont isolés pour correction.',
        'Les paramètres de connexion restent hors du job.',
      ],
      `Job : \`tDBInput\` (commandes du jour) → \`tMap\` (jointure avec les produits, calcul du montant) → \`tDBOutput\` (table \`faits_ventes\`), les produits introuvables partant vers un fichier de rejets.`,
      'Chargez un CSV dans PostgreSQL avec un contrôle des valeurs obligatoires.',
      [
        [
          'Quel est l’ordre d’un ETL ?',
          'Extraire, transformer, charger',
          ['Charger, effacer, trier', 'Transformer, éteindre, copier'],
          'C’est le sens du sigle.',
        ],
        [
          'Où placer le mot de passe d’une base ?',
          'Dans un contexte ou un coffre, hors du job',
          ['Dans le nom du composant', 'Dans le fichier de rejets'],
          'Le job peut être partagé sans le secret.',
        ],
      ],
    ],
    [
      'Airflow lance les traitements au bon moment et dans le bon ordre.',
      [
        'Un DAG décrit des tâches et leurs dépendances.',
        'La planification définit la fréquence.',
        'L’interface montre les réussites et les échecs.',
        'Une tâche peut être relancée seule.',
      ],
      `~~~python
from airflow.decorators import dag, task
from datetime import datetime

@dag(schedule="@daily", start_date=datetime(2026, 1, 1), catchup=False)
def ventes():
    @task
    def extraire(): return "ventes.csv"
    @task
    def charger(chemin): print("Chargement de", chemin)
    charger(extraire())

ventes()
~~~`,
      'Ajoutez une tâche de contrôle entre l’extraction et le chargement.',
      [
        [
          'Que décrit un DAG ?',
          'Des tâches et leur ordre, sans boucle',
          ['Une base de données', 'Un tableau de bord'],
          'Graphe orienté acyclique.',
        ],
        [
          'Que fait schedule="@daily" ?',
          'Lance le traitement chaque jour',
          ['Supprime les données chaque jour', 'Désactive le DAG'],
          'La fréquence est déclarative.',
        ],
      ],
    ],
    [
      'L’entrepôt organise les données pour répondre vite aux questions d’analyse.',
      [
        'La table de faits contient les mesures et les clés.',
        'Les dimensions décrivent : produit, client, date.',
        'Le grain précise ce que représente une ligne.',
      ],
      `~~~sql
CREATE TABLE dim_produit (produit_id INT PRIMARY KEY, nom TEXT, categorie TEXT);
CREATE TABLE faits_ventes (
  date_id INT, produit_id INT REFERENCES dim_produit,
  quantite INT, montant NUMERIC
);
~~~`,
      'Définissez le grain puis le modèle en étoile d’une billetterie.',
      [
        [
          'Que contient la table de faits ?',
          'Les mesures et les clés des dimensions',
          ['Uniquement des descriptions', 'Les mots de passe'],
          'Les dimensions décrivent les faits.',
        ],
        [
          'Qu’est-ce que le grain ?',
          'Ce que représente une ligne',
          ['La taille du disque', 'La couleur d’un schéma'],
          'Il se décide avant le modèle.',
        ],
      ],
    ],
    [
      'Le cloud fournit stockage et calcul à la demande ; le Big Data les répartit sur plusieurs machines.',
      [
        'Le stockage objet conserve des fichiers à faible coût.',
        'Spark traite de grands volumes en parallèle.',
        'Kafka transporte des flux d’événements.',
        'La facture suit l’usage : on surveille et on éteint l’inutile.',
      ],
      `Chaque nuit, les fichiers déposés dans un stockage objet sont lus par Spark ; pendant la journée, les ventes en magasin circulent dans un sujet Kafka.`,
      'Comparez les services de stockage de deux fournisseurs pour 500 Go.',
      [
        [
          'Quel outil transporte des flux d’événements ?',
          'Kafka',
          ['Excel', 'Photoshop'],
          'Il publie et distribue des messages.',
        ],
        [
          'Qu’est-ce que le stockage objet ?',
          'Des fichiers accessibles par une clé',
          ['Une base en mémoire', 'Un disque débranché'],
          'Il passe facilement à grande échelle.',
        ],
      ],
    ],
    [
      'Le mini-projet assemble un pipeline complet et documenté.',
      [
        'Collecter, transformer, charger, restituer.',
        'Rendre le pipeline rejouable sans doublons.',
        'Écrire comment le lancer et le dépanner.',
      ],
      `Chargement rejouable : supprimer les lignes du jour puis les réinsérer, dans une même transaction.

~~~sql
BEGIN;
DELETE FROM faits_ventes WHERE date_id = 20261127;
INSERT INTO faits_ventes SELECT * FROM staging_ventes WHERE date_id = 20261127;
COMMIT;
~~~`,
      'Livrez le pipeline, un schéma de son fonctionnement et un guide d’exploitation.',
      [
        [
          'Pourquoi un pipeline rejouable ?',
          'Pour le relancer sans créer de doublons',
          ['Pour ne jamais le lancer', 'Pour effacer la source'],
          'Les incidents imposent de relancer.',
        ],
        [
          'Que doit contenir la documentation ?',
          'Le lancement et le dépannage',
          ['Les secrets en clair', 'Rien'],
          'Une autre personne doit pouvoir l’exploiter.',
        ],
      ],
    ],
  ],
  INTERMEDIATE: [
    [
      'Un code de pipeline se maintient comme une application.',
      [
        'Séparer extraction, transformation et chargement en modules.',
        'Attraper les erreurs prévues, laisser échouer les autres.',
        'Journaliser les volumes traités.',
        'Tester les transformations avec de petits jeux.',
      ],
      `~~~python
def nettoyer(lignes: list[dict]) -> list[dict]:
    return [l for l in lignes if l.get("montant", 0) > 0]

def test_nettoyer():
    assert nettoyer([{"montant": 10}, {"montant": -1}]) == [{"montant": 10}]
~~~`,
      'Structurez un script existant en trois modules testés.',
      [
        [
          'Que tester en priorité ?',
          'Les transformations',
          ['La couleur du terminal', 'Le nom du dossier'],
          'Elles portent les règles métier.',
        ],
        [
          'Que journaliser ?',
          'Les volumes et les échecs',
          ['Les mots de passe', 'Rien'],
          'Les volumes révèlent les anomalies.',
        ],
      ],
    ],
    [
      'Docker garantit le même environnement du poste au serveur.',
      [
        'Une image est un modèle ; un conteneur, son exécution.',
        'Un volume conserve les données.',
        'Docker Compose lance plusieurs services ensemble.',
      ],
      `~~~yaml
services:
  db:
    image: postgres:18-alpine
    environment: { POSTGRES_PASSWORD: "\${MOT_DE_PASSE}" }
    volumes: [pgdata:/var/lib/postgresql]
  pipeline:
    build: .
    depends_on: [db]
volumes:
  pgdata:
~~~`,
      'Conteneurisez votre pipeline et sa base, puis relancez-les sur un autre poste.',
      [
        [
          'Différence entre image et conteneur ?',
          'Le conteneur est l’exécution d’une image',
          ['Aucune', 'L’image est une photo'],
          'Une image peut lancer plusieurs conteneurs.',
        ],
        [
          'À quoi sert un volume ?',
          'Conserver les données après l’arrêt',
          ['Augmenter le son', 'Compiler le code'],
          'Sans volume, elles disparaissent avec le conteneur.',
        ],
      ],
    ],
    [
      'Un DAG robuste supporte les relances, les retards et les pannes.',
      [
        'Chaque tâche traite une période précise.',
        'Les reprises automatiques gèrent les erreurs passagères.',
        'Le rattrapage rejoue les périodes manquées.',
        'Une alerte prévient en cas d’échec définitif.',
      ],
      `~~~python
@task(retries=3, retry_delay=timedelta(minutes=5))
def charger(jour: str):
    execute("DELETE FROM ventes WHERE jour = %s", (jour,))
    execute("INSERT INTO ventes SELECT * FROM staging WHERE jour = %s", (jour,))
~~~`,
      'Rejouez une semaine passée et vérifiez que les totaux ne changent pas.',
      [
        [
          'Pourquoi paramétrer une tâche par date ?',
          'Pour la rejouer sur la bonne période',
          ['Pour l’afficher', 'Pour la supprimer'],
          'Le résultat ne dépend pas de l’heure d’exécution.',
        ],
        [
          'À quoi servent les reprises ?',
          'Absorber les pannes passagères',
          ['Masquer toutes les erreurs', 'Doubler les données'],
          'Après les essais, l’échec est signalé.',
        ],
      ],
    ],
    [
      'dbt transforme les données en SQL versionné, testé et documenté.',
      [
        'Un modèle est une requête SELECT nommée.',
        '`ref` déclare les dépendances entre modèles.',
        'Des tests vérifient unicité et valeurs non nulles.',
        'Le mode incrémental ne traite que le nouveau.',
      ],
      `~~~sql
{{ config(materialized='incremental', unique_key='vente_id') }}
SELECT vente_id, client_id, montant, vendue_le
FROM {{ ref('stg_ventes') }}
{% if is_incremental() %}
WHERE vendue_le > (SELECT MAX(vendue_le) FROM {{ this }})
{% endif %}
~~~`,
      'Ajoutez les tests `unique` et `not_null` sur la clé de ce modèle.',
      [
        [
          'Que déclare la fonction ref ?',
          'Une dépendance vers un autre modèle',
          ['Un mot de passe', 'Une couleur'],
          'dbt en déduit l’ordre d’exécution.',
        ],
        [
          'Intérêt de l’incrémental ?',
          'Ne traiter que les données nouvelles',
          ['Supprimer l’historique', 'Éviter les tests'],
          'Le temps de calcul diminue.',
        ],
      ],
    ],
    [
      'La qualité se contrôle avant que les erreurs n’atteignent les rapports.',
      [
        'Définir des règles : complétude, unicité, plages attendues.',
        'Un contrat de données fixe le schéma entre producteur et consommateur.',
        'Un contrôle bloquant arrête le pipeline si nécessaire.',
      ],
      `~~~sql
SELECT COUNT(*) AS anomalies FROM staging_ventes
WHERE montant <= 0 OR client_id IS NULL OR vendue_le > now();
~~~

Si \`anomalies\` dépasse le seuil, le chargement est suspendu.`,
      'Écrivez cinq règles de qualité et décidez lesquelles bloquent.',
      [
        [
          'Qu’est-ce qu’un contrat de données ?',
          'Un accord sur le format et les règles des données',
          ['Un contrat de travail', 'Un fichier chiffré'],
          'Les changements sont annoncés et contrôlés.',
        ],
        [
          'Que faire d’une anomalie critique ?',
          'Bloquer et alerter',
          ['Publier quand même', 'La masquer'],
          'Un rapport faux coûte plus qu’un retard.',
        ],
      ],
    ],
    [
      'Le mini-projet livre un pipeline orchestré, testé et documenté.',
      [
        'Orchestrer avec Airflow et transformer avec dbt.',
        'Conteneuriser pour reproduire.',
        'Prouver la reprise après un échec.',
      ],
      `Ordre des tâches : extraire → contrôler la qualité → \`dbt run\` → \`dbt test\` → publier.`,
      'Simulez une source indisponible, puis rétablissez-la et relancez sans doublon.',
      [
        [
          'Quand publier les données ?',
          'Après la réussite des tests',
          ['Avant les contrôles', 'En cas d’échec'],
          'La publication valide la chaîne.',
        ],
        [
          'Comment prouver la reprise ?',
          'En provoquant une panne contrôlée',
          ['En l’affirmant', 'En supprimant les journaux'],
          'Seul l’essai montre que cela fonctionne.',
        ],
      ],
    ],
  ],
  ADVANCED: [
    [
      'Spark répartit le calcul sur plusieurs machines.',
      [
        'Les opérations sont paresseuses jusqu’à une action.',
        'Le partitionnement répartit les données.',
        'Les redistributions (shuffle) coûtent cher.',
        'Filtrer tôt réduit le volume traité.',
      ],
      `~~~python
ventes = spark.read.parquet("s3://lac/ventes/")
total = (ventes.filter("annee = 2026")
               .groupBy("ville").sum("montant"))
total.write.mode("overwrite").parquet("s3://lac/agregats/ville/")
~~~`,
      'Comparez le plan (`explain`) avant et après un filtre placé tôt.',
      [
        [
          'Quand Spark exécute-t-il les transformations ?',
          'Lorsqu’une action les demande',
          ['Dès leur écriture', 'Jamais'],
          'L’évaluation paresseuse permet d’optimiser.',
        ],
        [
          'Qu’est-ce qu’un shuffle ?',
          'Une redistribution des données entre machines',
          ['Un tri de fichiers local', 'Une suppression'],
          'Il sollicite réseau et disque.',
        ],
      ],
    ],
    [
      'Kafka est un journal distribué d’événements.',
      [
        'Un sujet est découpé en partitions.',
        'L’ordre n’est garanti que dans une partition.',
        'Un groupe de consommateurs se partage les partitions.',
        'La position (offset) permet de reprendre ou de rejouer.',
      ],
      `~~~python
producteur.send("ventes", key=b"magasin-12", value=b'{"montant": 15000}')
~~~

Même clé, même partition : les ventes d’un magasin restent ordonnées.`,
      'Choisissez la clé d’un sujet de commandes et justifiez le nombre de partitions.',
      [
        [
          'Que garantit une même clé ?',
          'La même partition, donc l’ordre',
          ['Un message unique', 'Un chiffrement'],
          'La clé détermine la partition.',
        ],
        [
          'À quoi sert l’offset ?',
          'Repérer où en est la lecture',
          ['Mesurer la taille d’écran', 'Supprimer un sujet'],
          'On peut reprendre ou relire.',
        ],
      ],
    ],
    [
      'Le traitement en continu calcule au fil de l’arrivée des données.',
      [
        'Des fenêtres temporelles découpent le flux.',
        'L’heure de l’événement diffère de l’heure de traitement.',
        'Un filigrane borne l’attente des données tardives.',
        'Les points de reprise permettent de repartir après panne.',
      ],
      `~~~python
(flux.withWatermark("heure", "10 minutes")
     .groupBy(window("heure", "5 minutes"), "magasin")
     .sum("montant")
     .writeStream.option("checkpointLocation", "/reprise/ventes"))
~~~`,
      'Expliquez ce qui arrive à un événement reçu avec 20 minutes de retard.',
      [
        [
          'À quoi sert un filigrane ?',
          'Fixer le retard toléré',
          ['Marquer les images', 'Chiffrer le flux'],
          'Au-delà, les données peuvent être écartées.',
        ],
        [
          'Rôle d’un point de reprise ?',
          'Reprendre sans tout recalculer',
          ['Arrêter le flux', 'Effacer l’état'],
          'L’état et la position sont sauvegardés.',
        ],
      ],
    ],
    [
      'Le lakehouse ajoute la fiabilité d’une base aux fichiers d’un data lake.',
      [
        'Parquet stocke en colonnes compressées.',
        'Les tables transactionnelles gèrent mises à jour et versions.',
        'Les zones brute, nettoyée et métier organisent les données.',
      ],
      `~~~sql
MERGE INTO clients c USING nouveautes n ON c.id = n.id
WHEN MATCHED THEN UPDATE SET *
WHEN NOT MATCHED THEN INSERT *;
~~~`,
      'Dessinez les trois zones pour des données de ventes et leurs règles d’accès.',
      [
        [
          'Avantage du format Parquet ?',
          'Ne lire que les colonnes utiles',
          ['Être lisible à l’œil nu', 'Contenir des vidéos'],
          'Le format en colonnes est efficace.',
        ],
        [
          'Que contient la zone brute ?',
          'Les données telles que reçues',
          ['Les rapports finaux', 'Les mots de passe'],
          'On peut ainsi tout recalculer.',
        ],
      ],
    ],
    [
      'L’infrastructure décrite par du code se relit, se versionne et se reproduit.',
      [
        'Terraform planifie avant d’appliquer.',
        'Les droits d’accès suivent le moindre privilège.',
        'Les étiquettes et budgets suivent les coûts.',
      ],
      `~~~text
resource "aws_s3_bucket" "lac" {
  bucket = "entreprise-lac-donnees"
  tags   = { equipe = "data", environnement = "test" }
}
~~~

\`terraform plan\` montre les changements avant \`terraform apply\`.`,
      'Décrivez un stockage et un rôle en lecture seule, puis relisez le plan.',
      [
        [
          'Que fait terraform plan ?',
          'Annonce les changements sans les appliquer',
          ['Supprime tout', 'Envoie la facture'],
          'On vérifie avant d’agir.',
        ],
        [
          'Qu’est-ce que le moindre privilège ?',
          'Accorder seulement les droits nécessaires',
          ['Donner tous les droits', 'N’avoir aucun accès'],
          'Les conséquences d’une fuite sont limitées.',
        ],
      ],
    ],
    [
      'Le projet déploie un pipeline temps réel de bout en bout.',
      [
        'Produire, traiter, stocker et restituer.',
        'Mesurer le retard entre l’événement et son affichage.',
        'Tester la reprise après arrêt d’un composant.',
      ],
      `Chaîne : application de caisse → Kafka → Spark en continu → table Delta → tableau de bord.`,
      'Arrêtez le traitement cinq minutes, relancez-le et montrez qu’aucune vente ne manque.',
      [
        [
          'Quel indicateur suivre en temps réel ?',
          'Le retard de traitement',
          ['La couleur du câble', 'Le nombre d’écrans'],
          'Il révèle un système qui décroche.',
        ],
        [
          'Comment vérifier l’absence de perte ?',
          'Comparer les totaux source et destination',
          ['Faire confiance', 'Supprimer la source'],
          'Le rapprochement le prouve.',
        ],
      ],
    ],
  ],
  EXPERT: [
    [
      'Choisir une architecture, c’est arbitrer entre besoins, compétences et coûts.',
      [
        'Entrepôt pour l’analyse structurée, lakehouse pour des données variées.',
        'Le temps réel n’est utile que si la décision est rapide.',
        'Le data mesh confie les données aux équipes métier.',
      ],
      `Un rapport quotidien ne justifie pas un flux continu : un traitement par lots est plus simple et moins cher.`,
      'Comparez deux architectures pour un cas donné avec une grille de critères.',
      [
        [
          'Quand le temps réel se justifie-t-il ?',
          'Quand une décision doit suivre l’événement de près',
          ['Toujours', 'Pour un bilan annuel'],
          'Sinon le coût n’apporte rien.',
        ],
        [
          'Principe du data mesh ?',
          'Les domaines publient leurs données comme des produits',
          ['Tout centraliser', 'Supprimer les règles'],
          'La responsabilité est répartie.',
        ],
      ],
    ],
    [
      'La fiabilité des données se mesure comme celle d’un service.',
      [
        'Surveiller fraîcheur, volume, schéma et distribution.',
        'Fixer des objectifs par jeu de données.',
        'Préparer la reprise après incident.',
      ],
      `Objectif : la table des ventes est à jour avant 7 h, 99 % des jours ; une alerte part à 6 h 30 en cas de retard.`,
      'Rédigez les objectifs et la procédure de reprise d’une table critique.',
      [
        [
          'Que mesure la fraîcheur ?',
          'L’âge des dernières données disponibles',
          ['La température', 'La taille du schéma'],
          'Des données anciennes trompent.',
        ],
        [
          'Pourquoi surveiller le volume ?',
          'Détecter une source incomplète',
          ['Payer plus', 'Changer de couleur'],
          'Une chute brutale signale un problème.',
        ],
      ],
    ],
    [
      'Gouverner une plateforme, c’est savoir quelles données existent et qui y accède.',
      [
        'Le catalogue décrit les jeux et leurs propriétaires.',
        'Le lignage montre d’où vient chaque donnée.',
        'Classification, masquage et journaux protègent les données sensibles.',
      ],
      `Avant de supprimer la colonne \`telephone\`, le lignage montre deux rapports et un export qui l’utilisent.`,
      'Classez les colonnes d’une base clients et définissez les accès.',
      [
        [
          'Que montre le lignage ?',
          'L’origine et les usages d’une donnée',
          ['La liste des salariés', 'La facture'],
          'Il mesure l’impact d’un changement.',
        ],
        [
          'Qu’est-ce que le masquage ?',
          'Cacher tout ou partie d’une valeur sensible',
          ['Supprimer la table', 'Chiffrer le câble'],
          'L’analyse reste possible sans exposer la donnée.',
        ],
      ],
    ],
    [
      'Optimiser, c’est obtenir le même service pour moins de temps et d’argent.',
      [
        'Partitionner selon les filtres fréquents.',
        'Dimensionner et arrêter les ressources inutiles.',
        'Attribuer les coûts aux équipes.',
      ],
      `Une table partitionnée par jour ne lit que 1 partition au lieu de 365 pour un rapport quotidien.`,
      'Identifiez les trois traitements les plus coûteux et proposez un gain chiffré.',
      [
        [
          'Sur quoi partitionner ?',
          'Les colonnes souvent filtrées',
          ['Une colonne jamais utilisée', 'Le hasard'],
          'Les partitions inutiles sont ignorées.',
        ],
        [
          'Pourquoi attribuer les coûts ?',
          'Responsabiliser et prioriser',
          ['Les cacher', 'Les augmenter'],
          'Chacun voit l’effet de ses usages.',
        ],
      ],
    ],
    [
      'Migrer sans rupture demande des étapes réversibles et des preuves.',
      [
        'Migrer par lots de faible risque.',
        'Écrire en double et comparer.',
        'Basculer quand les écarts sont expliqués.',
      ],
      `Pendant deux semaines, ancien et nouveau systèmes tournent ensemble ; un contrôle compare chaque matin les totaux par jour.`,
      'Planifiez la migration d’un entrepôt en précisant les critères de bascule.',
      [
        [
          'Pourquoi la double écriture ?',
          'Comparer avant de basculer',
          ['Doubler la facture sans raison', 'Perdre des données'],
          'Elle permet le retour arrière.',
        ],
        [
          'Quand basculer ?',
          'Quand les contrôles concordent',
          ['À date fixe quoi qu’il arrive', 'Sans vérification'],
          'Le critère est mesurable.',
        ],
      ],
    ],
    [
      'L’étude de cas : concevoir et défendre une plateforme cible.',
      [
        'Partir des usages et volumes.',
        'Chiffrer coûts et risques.',
        'Proposer une trajectoire par étapes.',
      ],
      `Cas : 40 sources, 2 To par mois, rapports quotidiens et détection de fraude en quelques minutes : lots pour les rapports, flux uniquement pour la fraude.`,
      'Soutenez votre dossier d’architecture et son plan de migration.',
      [
        [
          'Faut-il un flux continu pour tous les usages ?',
          'Non, seulement pour ceux qui l’exigent',
          ['Oui toujours', 'Jamais'],
          'Chaque usage a son rythme.',
        ],
        [
          'Que chiffrer dans le dossier ?',
          'Coûts, volumes et risques',
          ['Le nombre de pages', 'Rien'],
          'La décision repose sur ces éléments.',
        ],
      ],
    ],
  ],
};
