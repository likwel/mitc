import type { DomainExamples, ExampleFile } from './format.js';

const raw = String.raw;

const ventesCsv: ExampleFile = [
  'ventes.csv',
  'csv',
  raw`id,ville,montant
1,Antananarivo,15000
2,Toamasina,8000
3,Antananarivo,22000
4,Toliara,5000`,
];

export const engineerExamples: DomainExamples = {
  BEGINNER: {
    0: {
      intro: 'Explorer un fichier CSV depuis le terminal.',
      files: [
        [
          'explorer.sh',
          'bash',
          raw`head -n 3 ventes.csv
echo "Lignes : $(wc -l < ventes.csv)"
echo "Ventes par ville :"
tail -n +2 ventes.csv | cut -d, -f2 | sort | uniq -c`,
        ],
        ventesCsv,
      ],
      preview: [
        'texte',
        `$ bash explorer.sh
id,ville,montant
1,Antananarivo,15000
2,Toamasina,8000
Lignes : 5
Ventes par ville :
      2 Antananarivo
      1 Toamasina
      1 Toliara`,
      ],
      explain: [
        'head montre le début du fichier.',
        'cut garde la deuxième colonne, sort la trie, uniq -c compte.',
        'wc compte toutes les lignes, en-tête compris ; tail -n +2 l’écarte avant le comptage par ville.',
      ],
    },
    1: {
      intro: 'Nettoyer des données JSON avec pandas.',
      files: [
        [
          'nettoyer.py',
          'python',
          raw`import pandas as pd

ventes = pd.read_json("ventes.json")
print("Avant :", len(ventes), "lignes")
ventes = ventes.dropna(subset=["montant"]).drop_duplicates()
ventes.to_csv("ventes_propres.csv", index=False)
print("Après :", len(ventes), "lignes")
print("Total :", int(ventes["montant"].sum()))`,
        ],
        [
          'ventes.json',
          'json',
          raw`[
  {"id": 1, "montant": 15000},
  {"id": 2, "montant": null},
  {"id": 3, "montant": 8000},
  {"id": 3, "montant": 8000}
]`,
        ],
      ],
      preview: [
        'texte',
        `$ pip install pandas && python nettoyer.py
Avant : 4 lignes
Après : 2 lignes
Total : 23000`,
      ],
      explain: [
        'dropna retire la ligne sans montant.',
        'drop_duplicates retire la ligne répétée.',
        'Le résultat propre est enregistré en CSV.',
      ],
    },
    3: {
      intro: 'Un premier DAG Airflow en deux tâches.',
      files: [
        [
          'ventes_dag.py',
          'python',
          raw`from datetime import datetime
from airflow.decorators import dag, task

@dag(schedule="@daily", start_date=datetime(2026, 1, 1), catchup=False)
def ventes():
    @task
    def extraire():
        return "ventes.csv"

    @task
    def charger(chemin):
        print("Chargement de", chemin)

    charger(extraire())

ventes()`,
        ],
      ],
      preview: [
        'texte',
        `Graphe : extraire -> charger
[extraire] Returned value was: ventes.csv
[charger]  Chargement de ventes.csv
État du DAG : success`,
      ],
      explain: [
        'Le décorateur @dag déclare le traitement et sa fréquence.',
        'Le résultat d’extraire est transmis à charger, ce qui crée la dépendance.',
        'Déposez le fichier dans le dossier dags/ d’Airflow.',
      ],
    },
    4: {
      intro: 'Un petit modèle en étoile et une première question.',
      files: [
        [
          'etoile.sql',
          'sql',
          raw`DROP TABLE IF EXISTS faits_ventes, dim_produit;
CREATE TABLE dim_produit (produit_id int PRIMARY KEY, nom text, categorie text);
CREATE TABLE faits_ventes (date_id int, produit_id int REFERENCES dim_produit, quantite int, montant numeric);
INSERT INTO dim_produit VALUES (1, 'Vanille', 'Épices'), (2, 'Girofle', 'Épices'), (3, 'Café', 'Boissons');
INSERT INTO faits_ventes VALUES (20261101, 1, 2, 90000), (20261101, 2, 1, 15000), (20261102, 3, 4, 48000);

SELECT p.categorie, SUM(f.quantite) AS quantite, SUM(f.montant) AS montant
FROM faits_ventes f
JOIN dim_produit p USING (produit_id)
GROUP BY p.categorie
ORDER BY montant DESC;`,
        ],
      ],
      preview: [
        'tableau',
        `| categorie | quantite | montant |
| --- | --- | --- |
| Épices | 3 | 105000 |
| Boissons | 4 | 48000 |`,
      ],
      explain: [
        'La table de faits porte les mesures, la dimension les décrit.',
        'La jointure sur produit_id relie les deux.',
        'Le grain : une ligne par produit vendu et par jour.',
      ],
    },
    6: {
      intro: 'Un chargement rejouable : le relancer ne crée aucun doublon.',
      files: [
        [
          'chargement.sql',
          'sql',
          raw`DROP TABLE IF EXISTS cible, staging;
CREATE TABLE staging (date_id int, montant int);
CREATE TABLE cible (date_id int, montant int);
INSERT INTO staging VALUES (20261127, 15000), (20261127, 8000);

-- Premier passage
BEGIN;
DELETE FROM cible WHERE date_id = 20261127;
INSERT INTO cible SELECT * FROM staging WHERE date_id = 20261127;
COMMIT;
-- Relance après un incident
BEGIN;
DELETE FROM cible WHERE date_id = 20261127;
INSERT INTO cible SELECT * FROM staging WHERE date_id = 20261127;
COMMIT;

SELECT COUNT(*) AS lignes, SUM(montant) AS total FROM cible;`,
        ],
      ],
      preview: [
        'tableau',
        `| lignes | total |
| --- | --- |
| 2 | 23000 |`,
      ],
      explain: [
        'On supprime les lignes du jour avant de les réinsérer.',
        'La transaction évite un état à moitié chargé.',
        'Après deux passages, il n’y a toujours que deux lignes.',
      ],
    },
  },
  INTERMEDIATE: {
    0: {
      intro: 'Une transformation testée.',
      files: [
        [
          'pipeline.py',
          'python',
          raw`def nettoyer(lignes: list[dict]) -> list[dict]:
    """Garde les ventes dont le montant est strictement positif."""
    return [ligne for ligne in lignes if ligne.get("montant", 0) > 0]`,
        ],
        [
          'test_pipeline.py',
          'python',
          raw`from pipeline import nettoyer

def test_nettoyer():
    lignes = [{"montant": 10}, {"montant": -1}, {}]
    assert nettoyer(lignes) == [{"montant": 10}]`,
        ],
      ],
      preview: [
        'texte',
        `$ pip install pytest && pytest -q
.                                                                        [100%]
1 passed`,
      ],
      explain: [
        'La règle métier est dans une fonction sans accès réseau ni base.',
        'get("montant", 0) traite aussi les lignes sans montant.',
        'Le test décrit les trois cas : valide, négatif, absent.',
      ],
    },
    1: {
      intro: 'Un pipeline et sa base lancés ensemble.',
      files: [
        [
          'docker-compose.yml',
          'yaml',
          raw`services:
  db:
    image: postgres:18-alpine
    environment:
      POSTGRES_PASSWORD: exemple
    healthcheck:
      test: ['CMD-SHELL', 'pg_isready -U postgres']
      interval: 3s
  pipeline:
    build: .
    depends_on:
      db:
        condition: service_healthy`,
        ],
        [
          'Dockerfile',
          'dockerfile',
          raw`FROM python:3.13-alpine
WORKDIR /app
COPY pipeline.py .
CMD ["python", "pipeline.py"]`,
        ],
        ['pipeline.py', 'python', raw`print("Pipeline démarré : la base est prête")`],
      ],
      preview: [
        'texte',
        `$ docker compose up --build
db        | database system is ready to accept connections
pipeline  | Pipeline démarré : la base est prête
pipeline exited with code 0`,
      ],
      explain: [
        'Le healthcheck indique quand la base accepte les connexions.',
        'depends_on attend cet état avant de lancer le pipeline.',
        'Le mot de passe « exemple » ne sert qu’aux essais locaux.',
      ],
    },
    2: {
      intro: 'Une tâche qui supporte les pannes passagères et les relances.',
      files: [
        [
          'charger_dag.py',
          'python',
          raw`from datetime import datetime, timedelta
from airflow.decorators import dag, task

@dag(schedule="@daily", start_date=datetime(2026, 11, 1), catchup=True)
def chargement():
    @task(retries=3, retry_delay=timedelta(minutes=5))
    def charger(ds=None):
        print("DELETE FROM ventes WHERE jour = '" + ds + "'")
        print("INSERT INTO ventes SELECT * FROM staging WHERE jour = '" + ds + "'")

    charger()

chargement()`,
        ],
      ],
      preview: [
        'texte',
        `Exécution 2026-11-01
[charger] DELETE FROM ventes WHERE jour = '2026-11-01'
[charger] INSERT INTO ventes SELECT * FROM staging WHERE jour = '2026-11-01'
(en cas d'échec : 3 nouvelles tentatives espacées de 5 minutes)`,
      ],
      explain: [
        'ds est la date traitée : la rejouer donne le même résultat.',
        'catchup=True exécute les jours manqués.',
        'Dans un vrai pipeline, utilisez une requête paramétrée.',
      ],
    },
    3: {
      intro: 'Un modèle dbt incrémental.',
      files: [
        [
          'ventes_incrementales.sql',
          'sql',
          raw`{{ config(materialized='incremental', unique_key='vente_id') }}

SELECT vente_id, client_id, montant, vendue_le
FROM {{ ref('stg_ventes') }}
{% if is_incremental() %}
WHERE vendue_le > (SELECT MAX(vendue_le) FROM {{ this }})
{% endif %}`,
        ],
        [
          'schema.yml',
          'yaml',
          raw`version: 2
models:
  - name: ventes_incrementales
    columns:
      - name: vente_id
        tests: [unique, not_null]`,
        ],
      ],
      preview: [
        'texte',
        `$ dbt build --select ventes_incrementales
1 of 3 OK created incremental model ventes_incrementales
2 of 3 PASS not_null_ventes_incrementales_vente_id
3 of 3 PASS unique_ventes_incrementales_vente_id
Completed successfully`,
      ],
      explain: [
        'Au premier passage, toute la table est construite.',
        'Ensuite, seules les ventes plus récentes sont ajoutées.',
        'schema.yml vérifie que la clé est unique et renseignée.',
      ],
    },
    4: {
      intro: 'Compter les anomalies avant de charger.',
      files: [
        [
          'controle.sql',
          'sql',
          raw`DROP TABLE IF EXISTS staging_q;
CREATE TABLE staging_q (client_id int, montant int, vendue_le date);
INSERT INTO staging_q VALUES (1, 15000, '2026-11-20'), (NULL, 8000, '2026-11-21'),
  (3, -500, '2026-11-22'), (4, 12000, '2999-01-01');

SELECT COUNT(*) AS anomalies FROM staging_q
WHERE montant <= 0 OR client_id IS NULL OR vendue_le > CURRENT_DATE;`,
        ],
      ],
      preview: [
        'tableau',
        `| anomalies |
| --- |
| 3 |`,
      ],
      explain: [
        'Trois règles : montant positif, client renseigné, date non future.',
        'La première ligne est la seule valide.',
        'Au-delà du seuil fixé, le chargement est suspendu.',
      ],
    },
  },
  ADVANCED: {
    0: {
      intro: 'Un agrégat avec PySpark.',
      files: [
        [
          'agregats.py',
          'python',
          raw`from pyspark.sql import SparkSession

spark = SparkSession.builder.appName("agregats").getOrCreate()
ventes = spark.createDataFrame(
    [("Antananarivo", 2026, 15000), ("Toamasina", 2026, 8000), ("Antananarivo", 2025, 9000)],
    ["ville", "annee", "montant"],
)
total = ventes.filter("annee = 2026").groupBy("ville").sum("montant")
total.explain()
total.orderBy("ville").show()`,
        ],
      ],
      preview: [
        'texte',
        `$ pip install pyspark && python agregats.py
+------------+------------+
|       ville|sum(montant)|
+------------+------------+
|Antananarivo|       15000|
|   Toamasina|        8000|
+------------+------------+`,
      ],
      explain: [
        'filter est placé avant l’agrégation pour traiter moins de données.',
        'explain affiche le plan prévu par Spark.',
        'Rien n’est calculé avant show : l’évaluation est paresseuse.',
      ],
    },
    1: {
      intro: 'Publier des ventes dans Kafka avec une clé par magasin.',
      files: [
        [
          'producteur.py',
          'python',
          raw`import json
from kafka import KafkaProducer

producteur = KafkaProducer(bootstrap_servers="localhost:9092", acks="all")
for magasin, montant in [("magasin-12", 15000), ("magasin-07", 8000), ("magasin-12", 22000)]:
    envoi = producteur.send("ventes", key=magasin.encode(), value=json.dumps({"montant": montant}).encode())
    meta = envoi.get(timeout=10)
    print(magasin, "-> partition", meta.partition, "offset", meta.offset)
producteur.flush()`,
        ],
        [
          'docker-compose.yml',
          'yaml',
          raw`services:
  kafka:
    image: apache/kafka:latest
    ports: ['9092:9092']`,
        ],
      ],
      preview: [
        'texte',
        `$ docker compose up -d && pip install kafka-python && python producteur.py
magasin-12 -> partition 0 offset 0
magasin-07 -> partition 0 offset 1
magasin-12 -> partition 0 offset 2`,
      ],
      explain: [
        'La clé choisit la partition : un magasin garde l’ordre de ses ventes.',
        'acks="all" attend la confirmation des répliques.',
        'Avec une seule partition par défaut, tout arrive au même endroit.',
      ],
    },
    2: {
      intro: 'Compter des évènements par fenêtres, avec une source d’essai.',
      files: [
        [
          'flux.py',
          'python',
          raw`from pyspark.sql import SparkSession
from pyspark.sql.functions import window

spark = SparkSession.builder.appName("flux").getOrCreate()
evenements = spark.readStream.format("rate").option("rowsPerSecond", 2).load()
comptes = (evenements.withWatermark("timestamp", "10 seconds")
           .groupBy(window("timestamp", "5 seconds")).count())
requete = comptes.writeStream.outputMode("update").format("console").start()
requete.awaitTermination(20)`,
        ],
      ],
      preview: [
        'texte',
        `Batch: 3
+------------------------------------------+-----+
|window                                    |count|
+------------------------------------------+-----+
|{2026-11-27 10:00:05, 2026-11-27 10:00:10}|10   |
+------------------------------------------+-----+`,
      ],
      explain: [
        'La source « rate » produit des évènements sans infrastructure.',
        'Le filigrane tolère 10 secondes de retard.',
        'Chaque fenêtre de 5 secondes reçoit environ 10 évènements.',
      ],
    },
    3: {
      intro: 'Mettre à jour ou insérer en une seule instruction (PostgreSQL 15 ou plus).',
      files: [
        [
          'merge.sql',
          'sql',
          raw`DROP TABLE IF EXISTS clients_m, nouveautes;
CREATE TABLE clients_m (id int PRIMARY KEY, ville text);
CREATE TABLE nouveautes (id int PRIMARY KEY, ville text);
INSERT INTO clients_m VALUES (1, 'Antsirabe'), (2, 'Toliara');
INSERT INTO nouveautes VALUES (2, 'Toamasina'), (3, 'Mahajanga');

MERGE INTO clients_m c USING nouveautes n ON c.id = n.id
WHEN MATCHED THEN UPDATE SET ville = n.ville
WHEN NOT MATCHED THEN INSERT (id, ville) VALUES (n.id, n.ville);

SELECT * FROM clients_m ORDER BY id;`,
        ],
      ],
      preview: [
        'tableau',
        `| id | ville |
| --- | --- |
| 1 | Antsirabe |
| 2 | Toamasina |
| 3 | Mahajanga |`,
      ],
      explain: [
        'Le client 2 existe : sa ville est mise à jour.',
        'Le client 3 est nouveau : il est inséré.',
        'Les formats de tables lakehouse proposent la même instruction.',
      ],
    },
    4: {
      intro: 'Décrire une ressource avec Terraform, sans compte cloud.',
      files: [
        [
          'main.tf',
          'hcl',
          raw`terraform {
  required_providers {
    local = { source = "hashicorp/local" }
  }
}

resource "local_file" "fiche" {
  filename = "lac-donnees.txt"
  content  = "equipe=data\nenvironnement=test\n"
}`,
        ],
      ],
      preview: [
        'texte',
        `$ terraform init && terraform plan
  # local_file.fiche will be created
  + resource "local_file" "fiche" {
      + filename = "lac-donnees.txt"
    }
Plan: 1 to add, 0 to change, 0 to destroy.`,
      ],
      explain: [
        'Le fournisseur local permet d’apprendre sans dépense.',
        'plan annonce les changements, apply les réalise.',
        'La même logique s’applique à un stockage dans le cloud.',
      ],
    },
  },
};
