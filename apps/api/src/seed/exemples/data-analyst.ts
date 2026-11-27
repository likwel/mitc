import type { DomainExamples, ExampleFile } from './format.js';

const raw = String.raw;

const ventesCsv: ExampleFile = [
  'ventes.csv',
  'csv',
  raw`date;ville;code;montant
2026-09-05;Toamasina;P1;120000
2026-09-18;Antsirabe;P2;80000
2026-10-02;Toamasina;P2;95000
2026-10-21;Antsirabe;P1;60000`,
];

export const analystExamples: DomainExamples = {
  BEGINNER: {
    0: {
      intro:
        'Importez les deux fichiers dans Excel (Données > À partir d’un fichier texte/CSV), puis saisissez les formules.',
      files: [
        [
          'formules.txt',
          'text',
          raw`Prix du produit de chaque vente (dans la feuille ventes) :
=RECHERCHEX([@code]; produits[code]; produits[prix]; "Inconnu")

Total des ventes de Toamasina :
=SOMME.SI.ENS(ventes[montant]; ventes[ville]; "Toamasina")`,
        ],
        ventesCsv,
        [
          'produits.csv',
          'csv',
          raw`code;nom;prix
P1;Vanille;60000
P2;Café;12000`,
        ],
      ],
      preview: [
        'tableau',
        `| date | ville | code | montant | prix |
| --- | --- | --- | --- | --- |
| 05/09/2026 | Toamasina | P1 | 120000 | 60000 |
| 18/09/2026 | Antsirabe | P2 | 80000 | 12000 |
| 02/10/2026 | Toamasina | P2 | 95000 | 12000 |
| 21/10/2026 | Antsirabe | P1 | 60000 | 60000 |

Total Toamasina : **215000**`,
      ],
      explain: [
        'RECHERCHEX cherche le code dans la table produits et rapporte le prix.',
        'SOMME.SI.ENS additionne les montants des lignes qui remplissent le critère.',
        'Créez des tableaux (Ctrl+T) nommés ventes et produits pour utiliser ces noms.',
      ],
    },
    1: {
      intro: 'Le chiffre d’affaires par ville, au-delà d’un seuil.',
      files: [
        [
          'ventes.sql',
          'sql',
          raw`DROP TABLE IF EXISTS ventes, clients;
CREATE TABLE clients (id int PRIMARY KEY, ville text);
CREATE TABLE ventes (id int PRIMARY KEY, client_id int REFERENCES clients, montant int);
INSERT INTO clients VALUES (1, 'Antananarivo'), (2, 'Toamasina'), (3, 'Toliara');
INSERT INTO ventes VALUES (1, 1, 900000), (2, 1, 700000), (3, 2, 1200000), (4, 3, 400000);

SELECT c.ville, SUM(v.montant) AS total
FROM ventes v
JOIN clients c ON c.id = v.client_id
GROUP BY c.ville
HAVING SUM(v.montant) > 1000000
ORDER BY total DESC;`,
        ],
      ],
      preview: [
        'tableau',
        `| ville | total |
| --- | --- |
| Antananarivo | 1600000 |
| Toamasina | 1200000 |`,
      ],
      explain: [
        'JOIN rattache chaque vente à la ville de son client.',
        'GROUP BY forme un groupe par ville, SUM les additionne.',
        'HAVING retire Toliara, dont le total ne dépasse pas un million.',
      ],
    },
    2: {
      intro: 'Deux mesures DAX à créer dans Power BI après avoir importé le fichier.',
      files: [
        [
          'mesures.dax',
          'text',
          raw`Chiffre d'affaires = SUM(ventes[montant])

Panier moyen = DIVIDE([Chiffre d'affaires], COUNTROWS(ventes))`,
        ],
        ventesCsv,
      ],
      preview: [
        'tableau',
        `| ville | Chiffre d'affaires | Panier moyen |
| --- | --- | --- |
| Antsirabe | 140000 | 70000 |
| Toamasina | 215000 | 107500 |
| Total | 355000 | 88750 |`,
      ],
      explain: [
        'Une mesure se recalcule pour chaque ligne du visuel selon le filtre « ville ».',
        'DIVIDE renvoie vide au lieu d’une erreur si le nombre de ventes vaut zéro.',
        'La ligne Total applique la même formule à toutes les ventes.',
      ],
    },
  },
  INTERMEDIATE: {
    0: {
      intro: 'L’évolution mensuelle avec une fonction de fenêtre.',
      files: [
        [
          'evolution.sql',
          'sql',
          raw`DROP TABLE IF EXISTS ventes_m;
CREATE TABLE ventes_m (date_vente date, montant int);
INSERT INTO ventes_m VALUES
  ('2026-08-03', 400000), ('2026-08-20', 350000),
  ('2026-09-11', 900000), ('2026-10-07', 600000);

WITH mensuel AS (
  SELECT to_char(date_vente, 'YYYY-MM') AS mois, SUM(montant) AS total
  FROM ventes_m GROUP BY 1
)
SELECT mois, total, total - LAG(total) OVER (ORDER BY mois) AS evolution
FROM mensuel
ORDER BY mois;`,
        ],
      ],
      preview: [
        'tableau',
        `| mois | total | evolution |
| --- | --- | --- |
| 2026-08 | 750000 | |
| 2026-09 | 900000 | 150000 |
| 2026-10 | 600000 | -300000 |`,
      ],
      explain: [
        'La CTE mensuel calcule un total par mois.',
        'LAG lit le total du mois précédent sans supprimer de ligne.',
        'Le premier mois n’a pas de précédent : l’évolution est vide.',
      ],
    },
    1: {
      intro: 'Préparer un CSV avec Power Query : collez le code dans l’éditeur avancé.',
      files: [
        [
          'preparer.pq',
          'text',
          raw`let
  Source = Csv.Document(File.Contents("C:\formeo\ventes.csv"), [Delimiter=";", Encoding=65001]),
  Entetes = Table.PromoteHeaders(Source),
  Types = Table.TransformColumnTypes(Entetes, {{"date", type date}, {"montant", Int64.Type}})
in
  Types`,
        ],
        ventesCsv,
      ],
      preview: [
        'tableau',
        `| date | ville | code | montant |
| --- | --- | --- | --- |
| 05/09/2026 | Toamasina | P1 | 120000 |
| 18/09/2026 | Antsirabe | P2 | 80000 |
| 02/10/2026 | Toamasina | P2 | 95000 |
| 21/10/2026 | Antsirabe | P1 | 60000 |`,
      ],
      explain: [
        'Source lit le fichier ; adaptez son chemin à votre poste.',
        'PromoteHeaders utilise la première ligne comme noms de colonnes.',
        'Les types « date » et « nombre entier » permettent les calculs.',
      ],
    },
    2: {
      intro: 'Comparer avec la même période de l’an dernier.',
      files: [
        [
          'temps.dax',
          'text',
          raw`Ventes = SUM(faits[montant])

Ventes N-1 = CALCULATE([Ventes], SAMEPERIODLASTYEAR(Dates[Date]))

Croissance = DIVIDE([Ventes] - [Ventes N-1], [Ventes N-1])`,
        ],
      ],
      preview: [
        'tableau',
        `| Mois | Ventes | Ventes N-1 | Croissance |
| --- | --- | --- | --- |
| Septembre | 200000 | 160000 | 25 % |
| Octobre | 155000 | 155000 | 0 % |`,
      ],
      explain: [
        'CALCULATE remplace le filtre de date par celui de l’année précédente.',
        'La table Dates doit contenir tous les jours et être marquée comme table de dates.',
        'La croissance s’affiche au format pourcentage.',
      ],
    },
    4: {
      intro: 'Chaque responsable ne voit que sa région (rôle de sécurité Power BI).',
      files: [
        [
          'role.dax',
          'text',
          raw`// Filtre à placer sur la table ventes, dans « Gérer les rôles »
[region] IN SELECTCOLUMNS(
  FILTER(acces, acces[email] = USERPRINCIPALNAME()), "r", acces[region])`,
        ],
        [
          'acces.csv',
          'csv',
          raw`email;region
hery@exemple.mg;Est
voahangy@exemple.mg;Sud`,
        ],
      ],
      preview: [
        'tableau',
        `| Utilisateur | Régions visibles |
| --- | --- |
| hery@exemple.mg | Est |
| voahangy@exemple.mg | Sud |
| autre compte | aucune |`,
      ],
      explain: [
        'USERPRINCIPALNAME() donne l’adresse de la personne connectée.',
        'FILTER garde ses lignes dans la table acces.',
        'IN ne laisse passer que les ventes de ces régions.',
      ],
    },
    5: {
      intro: 'Le contrôle indispensable : le rapport doit retrouver le total de la source.',
      files: [
        [
          'controle.sql',
          'sql',
          raw`DROP TABLE IF EXISTS source_v, rapport_v;
CREATE TABLE source_v (montant int);
CREATE TABLE rapport_v (ville text, total int);
INSERT INTO source_v VALUES (120000), (80000), (95000), (60000);
INSERT INTO rapport_v VALUES ('Toamasina', 215000), ('Antsirabe', 140000);

SELECT (SELECT SUM(montant) FROM source_v) AS source,
       (SELECT SUM(total) FROM rapport_v) AS rapport,
       (SELECT SUM(montant) FROM source_v) - (SELECT SUM(total) FROM rapport_v) AS ecart;`,
        ],
      ],
      preview: [
        'tableau',
        `| source | rapport | ecart |
| --- | --- | --- |
| 355000 | 355000 | 0 |`,
      ],
      explain: [
        'On additionne indépendamment la source et le rapport.',
        'Un écart nul valide les jointures et les filtres.',
        'Tout écart doit être expliqué avant de publier.',
      ],
    },
  },
  ADVANCED: {
    0: {
      intro: 'Un rapport mensuel par ville, rejouable à chaque nouvelle donnée.',
      files: [
        [
          'rapport.py',
          'python',
          raw`import pandas as pd

ventes = pd.read_csv("ventes.csv", sep=";", parse_dates=["date"])
ventes["mois"] = ventes["date"].dt.strftime("%Y-%m")
mensuel = ventes.pivot_table(index="mois", columns="ville", values="montant", aggfunc="sum", fill_value=0)
print(mensuel.to_string())
mensuel.to_csv("rapport_mensuel.csv", sep=";")`,
        ],
        ventesCsv,
      ],
      preview: [
        'texte',
        `$ pip install pandas && python rapport.py
ville    Antsirabe  Toamasina
mois
2026-09      80000     120000
2026-10      60000      95000`,
      ],
      explain: [
        'parse_dates transforme le texte en dates.',
        'pivot_table croise les mois et les villes en additionnant les montants.',
        'Le résultat est aussi enregistré dans rapport_mensuel.csv.',
      ],
    },
    1: {
      intro: 'Comparer deux taux de conversion.',
      files: [
        [
          'test_ab.py',
          'python',
          raw`from statsmodels.stats.proportion import proportions_ztest

achats = [240, 290]
visiteurs = [4000, 4000]
statistique, p = proportions_ztest(count=achats, nobs=visiteurs)

for version, a, n in zip("AB", achats, visiteurs):
    print(f"Version {version} : {a / n:.2%}")
print(f"p = {p:.3f}")
print("Écart significatif au seuil de 5 %" if p < 0.05 else "Pas de conclusion au seuil de 5 %")`,
        ],
      ],
      preview: [
        'texte',
        `$ pip install statsmodels && python test_ab.py
Version A : 6.00%
Version B : 7.25%
p = 0.025
Écart significatif au seuil de 5 %`,
      ],
      explain: [
        'count donne les succès, nobs le nombre de personnes exposées.',
        'p mesure la compatibilité des résultats avec « aucune différence ».',
        'Le seuil de 5 % est choisi avant le test.',
      ],
    },
    2: {
      intro: 'Prévoir six mois d’une série saisonnière.',
      files: [
        [
          'prevision.py',
          'python',
          raw`import numpy as np
import pandas as pd
from statsmodels.tsa.holtwinters import ExponentialSmoothing

mois = pd.date_range("2022-01-01", periods=48, freq="MS")
t = np.arange(48)
serie = pd.Series(100 + 2 * t + 20 * np.sin(2 * np.pi * t / 12), index=mois)

apprentissage, test = serie[:-6], serie[-6:]
modele = ExponentialSmoothing(apprentissage, trend="add", seasonal="add", seasonal_periods=12).fit()
prevision = modele.forecast(6)
naive = serie.shift(12)[-6:]

print(f"Erreur du modèle   : {(prevision - test).abs().mean():.1f}")
print(f"Erreur naïve (N-1) : {(naive - test).abs().mean():.1f}")`,
        ],
      ],
      preview: [
        'texte',
        `$ pip install pandas statsmodels && python prevision.py
Erreur du modèle   : 0.0
Erreur naïve (N-1) : 24.0`,
      ],
      explain: [
        'La série fabriquée combine une tendance et une saison de 12 mois.',
        'Les six derniers mois servent seulement à évaluer.',
        'Sans bruit, le modèle retrouve la série ; la méthode naïve oublie la tendance.',
      ],
    },
    3: {
      intro: 'Calculer récence, fréquence et montant par client.',
      files: [
        [
          'rfm.py',
          'python',
          raw`import pandas as pd

ventes = pd.read_csv("achats.csv", sep=";", parse_dates=["date"])
reference = pd.Timestamp("2026-11-01")
rfm = ventes.groupby("client").agg(
    recence=("date", lambda d: (reference - d.max()).days),
    frequence=("date", "count"),
    montant=("montant", "sum"),
)
print(rfm.to_string())`,
        ],
        [
          'achats.csv',
          'csv',
          raw`client;date;montant
Aina;2026-10-28;50000
Aina;2026-09-12;70000
Rivo;2026-06-03;200000
Zo;2026-10-15;30000`,
        ],
      ],
      preview: [
        'texte',
        `$ python rfm.py
        recence  frequence  montant
client
Aina          4          2   120000
Rivo        151          1   200000
Zo           17          1    30000`,
      ],
      explain: [
        'La récence compte les jours depuis le dernier achat.',
        'La fréquence compte les achats, le montant les additionne.',
        'Rivo dépense beaucoup mais n’est plus venu : une relance est à envisager.',
      ],
    },
  },
  EXPERT: {
    2: {
      intro: 'Un indicateur défini une seule fois, au format d’une couche sémantique.',
      files: [
        [
          'metriques.yml',
          'yaml',
          raw`metrics:
  - name: panier_moyen
    description: Chiffre d'affaires divisé par le nombre de commandes payées
    type: ratio
    numerator: chiffre_affaires
    denominator: commandes_payees`,
        ],
      ],
      preview: [
        'tableau',
        `| Indicateur | Numérateur | Dénominateur | Valeur d'exemple |
| --- | --- | --- | --- |
| panier_moyen | 355 000 | 4 | 88 750 |`,
      ],
      explain: [
        'name est le nom utilisé par tous les outils.',
        'La description fixe la règle : seules les commandes payées comptent.',
        'Le fichier est versionné : chaque changement de calcul est relu.',
      ],
    },
  },
};
