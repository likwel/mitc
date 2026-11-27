import type { DomainExamples } from './format.js';

const raw = String.raw;

export const datascienceExamples: DomainExamples = {
  BEGINNER: {
    1: {
      intro: 'Une demande précise à un assistant de code, et le résultat attendu.',
      files: [
        [
          'prompt.txt',
          'text',
          raw`Crée un formulaire React « nouveau produit » avec les champs nom et prix.
Refuse un prix négatif, affiche l'erreur sous le champ,
et écris un test qui couvre ce refus.`,
        ],
      ],
      preview: [
        'html',
        '<style>body{font-family:sans-serif;padding:8px}label{display:block;margin-top:8px}input{padding:6px;border:1px solid #999;border-radius:6px}.e{color:#b91c1c;margin:4px 0}</style><label>Nom <input value="Café"></label><label>Prix <input value="-5"></label><p class="e">Le prix doit être positif.</p><button>Ajouter</button>',
      ],
      explain: [
        'La demande nomme les champs et la règle à respecter.',
        'L’emplacement du message d’erreur est précisé.',
        'Exiger un test permet de vérifier la proposition.',
      ],
    },
    2: {
      intro: 'La question posée à l’assistant, le schéma fourni et la requête obtenue, à vérifier.',
      files: [
        [
          'prompt.txt',
          'text',
          raw`Tables : ventes(id, client_id, montant, date_vente), clients(id, ville).
Question : montant total par ville en octobre 2026.
Donne la requête PostgreSQL et explique chaque jointure.`,
        ],
        [
          'verification.sql',
          'sql',
          raw`DROP TABLE IF EXISTS ventes_ia, clients_ia;
CREATE TABLE clients_ia (id int PRIMARY KEY, ville text);
CREATE TABLE ventes_ia (id int, client_id int, montant int, date_vente date);
INSERT INTO clients_ia VALUES (1, 'Antananarivo'), (2, 'Toamasina');
INSERT INTO ventes_ia VALUES (1, 1, 50000, '2026-10-03'), (2, 2, 20000, '2026-10-30'),
  (3, 1, 90000, '2026-11-01');

SELECT c.ville, SUM(v.montant) AS total
FROM ventes_ia v
JOIN clients_ia c ON c.id = v.client_id
WHERE v.date_vente >= '2026-10-01' AND v.date_vente < '2026-11-01'
GROUP BY c.ville
ORDER BY total DESC;`,
        ],
      ],
      preview: [
        'tableau',
        `| ville | total |
| --- | --- |
| Antananarivo | 50000 |
| Toamasina | 20000 |`,
      ],
      explain: [
        'Le schéma permet à l’assistant d’écrire les bonnes jointures.',
        'La borne « < 1er novembre » inclut tout le mois d’octobre.',
        'La vente de novembre doit disparaître du résultat : vérifiez-le.',
      ],
    },
    3: {
      intro: 'Un serveur de discussion qui garde la clé côté serveur (réponse simulée sans clé).',
      files: [
        [
          'server.mjs',
          'js',
          raw`import express from 'express';

const app = express();
app.use(express.json());

async function appelerModele(question) {
  // Remplacez par l'appel à l'API choisie, avec process.env.CLE_API.
  return 'Réponse simulée à : ' + question;
}

app.post('/api/chat', async (req, res) => {
  const question = String(req.body?.question ?? '').slice(0, 500);
  if (!question) return res.status(400).json({ erreur: 'Question vide' });
  res.json({ reponse: await appelerModele(question) });
});

app.listen(3000);`,
        ],
      ],
      preview: [
        'texte',
        `$ npm install express && node server.mjs

$ curl -X POST localhost:3000/api/chat -H "Content-Type: application/json" -d '{"question":"Vos horaires ?"}'
{"reponse":"Réponse simulée à : Vos horaires ?"}`,
      ],
      explain: [
        'Le navigateur parle à votre serveur, jamais directement à l’API payante.',
        'La question est limitée à 500 caractères.',
        'Une question vide est refusée avant tout appel.',
      ],
    },
  },
  INTERMEDIATE: {
    0: {
      intro: 'Un premier regard sur un jeu de données.',
      files: [
        [
          'explorer.py',
          'python',
          raw`import pandas as pd

clients = pd.read_csv("clients.csv")
print(clients.shape)
print(clients.isna().mean().round(2).to_string())
encodes = pd.get_dummies(clients, columns=["ville"], dtype=int)
print(encodes.columns.tolist())`,
        ],
        [
          'clients.csv',
          'csv',
          raw`age,ville,achats
34,Antsirabe,5
,Toamasina,2
51,Antsirabe,
28,Toliara,7`,
        ],
      ],
      preview: [
        'texte',
        `$ pip install pandas && python explorer.py
(4, 3)
age       0.25
ville     0.00
achats    0.25
['age', 'achats', 'ville_Antsirabe', 'ville_Toamasina', 'ville_Toliara']`,
      ],
      explain: [
        'shape donne le nombre de lignes et de colonnes.',
        'isna().mean() mesure la part de valeurs manquantes.',
        'get_dummies crée une colonne par ville.',
      ],
    },
    1: {
      intro: 'Une régression régularisée comparée à une référence.',
      files: [
        [
          'regression.py',
          'python',
          raw`from sklearn.datasets import make_regression
from sklearn.dummy import DummyRegressor
from sklearn.linear_model import Ridge
from sklearn.metrics import mean_absolute_error
from sklearn.model_selection import train_test_split

X, y = make_regression(n_samples=300, n_features=5, noise=10, random_state=0)
X_train, X_test, y_train, y_test = train_test_split(X, y, random_state=0)
for nom, modele in [("Moyenne", DummyRegressor()), ("Ridge", Ridge(alpha=1.0))]:
    modele.fit(X_train, y_train)
    print(f"{nom:8} MAE = {mean_absolute_error(y_test, modele.predict(X_test)):.1f}")`,
        ],
      ],
      preview: [
        'texte',
        `$ pip install scikit-learn && python regression.py
Moyenne  MAE = 84.9
Ridge    MAE = 8.3`,
      ],
      explain: [
        'La référence prédit toujours la moyenne.',
        'Ridge doit faire nettement mieux pour être utile.',
        'MAE exprime l’erreur dans l’unité de la cible.',
      ],
    },
    2: {
      intro: 'Une forêt aléatoire et son rapport de classification.',
      files: [
        [
          'classification.py',
          'python',
          raw`from sklearn.datasets import make_classification
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import precision_score, recall_score
from sklearn.model_selection import train_test_split

X, y = make_classification(n_samples=1000, weights=[0.9], random_state=0)
X_train, X_test, y_train, y_test = train_test_split(X, y, stratify=y, random_state=0)
foret = RandomForestClassifier(random_state=0).fit(X_train, y_train)
prediction = foret.predict(X_test)
print(f"précision {precision_score(y_test, prediction):.2f}")
print(f"rappel    {recall_score(y_test, prediction):.2f}")`,
        ],
      ],
      preview: [
        'texte',
        `$ python classification.py
précision 1.00
rappel    0.80`,
      ],
      explain: [
        '90 % des exemples sont négatifs : l’exactitude seule tromperait.',
        'stratify garde la même proportion dans les deux jeux.',
        'Le rappel dit quelle part des cas positifs est retrouvée.',
      ],
    },
    3: {
      intro: 'Une validation croisée sans fuite de données.',
      files: [
        [
          'validation.py',
          'python',
          raw`from sklearn.datasets import make_classification
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import cross_val_score
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

X, y = make_classification(n_samples=500, random_state=0)
chaine = make_pipeline(StandardScaler(), LogisticRegression())
scores = cross_val_score(chaine, X, y, cv=5)
print("scores :", scores.round(2))
print("moyenne :", scores.mean().round(2))`,
        ],
      ],
      preview: [
        'texte',
        `$ python validation.py
scores : [0.73 0.79 0.85 0.82 0.8 ]
moyenne : 0.8`,
      ],
      explain: [
        'La normalisation est apprise à l’intérieur de chaque découpage.',
        'Cinq scores montrent la variabilité.',
        'La moyenne résume la performance attendue.',
      ],
    },
    4: {
      intro: 'Mesurer l’importance des variables par permutation.',
      files: [
        [
          'importance.py',
          'python',
          raw`from sklearn.datasets import make_classification
from sklearn.ensemble import RandomForestClassifier
from sklearn.inspection import permutation_importance
from sklearn.model_selection import train_test_split

X, y = make_classification(n_samples=600, n_features=4, n_informative=2, n_redundant=0,
                           shuffle=False, random_state=0)
X_train, X_test, y_train, y_test = train_test_split(X, y, random_state=0)
foret = RandomForestClassifier(random_state=0).fit(X_train, y_train)
resultat = permutation_importance(foret, X_test, y_test, n_repeats=10, random_state=0)
for numero, importance in enumerate(resultat.importances_mean):
    print(f"variable {numero} : {importance:.2f}")`,
        ],
      ],
      preview: [
        'texte',
        `$ python importance.py
variable 0 : 0.08
variable 1 : 0.43
variable 2 : -0.00
variable 3 : -0.01`,
      ],
      explain: [
        'Les variables 0 et 1 portent l’information, les 2 et 3 sont du bruit.',
        'Mélanger une variable utile fait chuter le score.',
        'Une importance n’est pas une preuve de causalité.',
      ],
    },
  },
  ADVANCED: {
    0: {
      intro: 'La boucle d’apprentissage d’un réseau avec PyTorch.',
      files: [
        [
          'entrainement.py',
          'python',
          raw`import torch
from torch import nn

torch.manual_seed(0)
X = torch.randn(256, 4)
y = (X[:, 0] + X[:, 1] > 0).long()
modele = nn.Sequential(nn.Linear(4, 16), nn.ReLU(), nn.Linear(16, 2))
optimiseur = torch.optim.Adam(modele.parameters(), lr=0.01)
critere = nn.CrossEntropyLoss()

for epoque in range(1, 51):
    optimiseur.zero_grad()
    perte = critere(modele(X), y)
    perte.backward()
    optimiseur.step()
    if epoque % 10 == 0:
        print(f"époque {epoque} : perte {perte.item():.3f}")`,
        ],
      ],
      preview: [
        'texte',
        `$ pip install torch && python entrainement.py
époque 10 : perte 0.475
époque 20 : perte 0.290
époque 30 : perte 0.178
époque 40 : perte 0.120
époque 50 : perte 0.089
(valeurs indicatives)`,
      ],
      explain: [
        'zero_grad efface les gradients précédents.',
        'backward calcule les corrections, step les applique.',
        'La perte doit diminuer au fil des époques.',
      ],
    },
    1: {
      intro: 'Réutiliser un réseau d’images pour trois nouvelles classes.',
      files: [
        [
          'transfert.py',
          'python',
          raw`import torch
import torchvision

modele = torchvision.models.resnet18(weights="DEFAULT")
for parametre in modele.parameters():
    parametre.requires_grad = False
modele.fc = torch.nn.Linear(modele.fc.in_features, 3)

entraines = sum(p.numel() for p in modele.parameters() if p.requires_grad)
total = sum(p.numel() for p in modele.parameters())
print(f"paramètres entraînés : {entraines} sur {total}")
print(modele(torch.randn(1, 3, 224, 224)).shape)`,
        ],
      ],
      preview: [
        'texte',
        `$ pip install torch torchvision && python transfert.py
paramètres entraînés : 1539 sur 11178051
torch.Size([1, 3])`,
      ],
      explain: [
        'Les couches pré-entraînées sont gelées.',
        'Seule la nouvelle dernière couche apprend.',
        'La sortie contient un score par classe.',
      ],
    },
    2: {
      intro: 'Classer un avis avec un modèle de langue pré-entraîné.',
      files: [
        [
          'avis.py',
          'python',
          raw`from transformers import pipeline

classer = pipeline("text-classification", model="nlptown/bert-base-multilingual-uncased-sentiment")
for avis in ["La livraison était rapide, merci !", "Produit abîmé et aucune réponse."]:
    resultat = classer(avis)[0]
    print(resultat["label"], round(resultat["score"], 2), "-", avis)`,
        ],
      ],
      preview: [
        'texte',
        `$ pip install transformers torch && python avis.py
5 stars 0.62 - La livraison était rapide, merci !
1 star 0.71 - Produit abîmé et aucune réponse.
(valeurs indicatives, le modèle est téléchargé au premier lancement)`,
      ],
      explain: [
        'pipeline réunit découpage du texte et modèle.',
        'Le modèle choisi note de 1 à 5 étoiles en plusieurs langues.',
        'Évaluez-le sur vos propres avis avant de vous y fier.',
      ],
    },
    3: {
      intro: 'Garder la trace de chaque essai avec MLflow.',
      files: [
        [
          'suivi.py',
          'python',
          raw`import mlflow

for lr, f1 in [(0.001, 0.78), (0.0003, 0.84)]:
    with mlflow.start_run():
        mlflow.log_param("lr", lr)
        mlflow.log_metric("val_f1", f1)
        print("essai enregistré :", lr, f1)`,
        ],
      ],
      preview: [
        'tableau',
        `| Essai | lr | val_f1 |
| --- | --- | --- |
| 1 | 0.001 | 0.78 |
| 2 | 0.0003 | 0.84 |`,
      ],
      explain: [
        'Chaque run garde ses paramètres et ses résultats.',
        'La commande mlflow ui affiche la comparaison.',
        'Le meilleur essai se retrouve avec son réglage.',
      ],
    },
    4: {
      intro: 'Utiliser le GPU s’il est présent, sinon le processeur.',
      files: [
        [
          'appareil.py',
          'python',
          raw`import torch

appareil = "cuda" if torch.cuda.is_available() else "cpu"
modele = torch.nn.Linear(10, 1).to(appareil)
lot = torch.randn(32, 10).to(appareil)
print("appareil :", appareil)
print(modele(lot).shape)`,
        ],
      ],
      preview: [
        'texte',
        `$ python appareil.py
appareil : cpu
torch.Size([32, 1])`,
      ],
      explain: [
        'Le modèle et les données doivent être sur le même appareil.',
        'Le code fonctionne avec ou sans carte graphique.',
        '32 est la taille du lot : réduisez-la si la mémoire manque.',
      ],
    },
  },
  EXPERT: {
    1: {
      intro: 'Servir un modèle par une API avec des entrées validées.',
      files: [
        [
          'api.py',
          'python',
          raw`from fastapi import FastAPI
from pydantic import BaseModel, Field

app = FastAPI()

class Client(BaseModel):
    achats: int = Field(ge=0)
    jours_sans_achat: int = Field(ge=0)

@app.post("/predire")
def predire(client: Client):
    # Règle de remplacement : chargez ici votre modèle entraîné.
    risque = min(1.0, client.jours_sans_achat / (30 * (1 + client.achats)))
    return {"risque": round(risque, 2)}`,
        ],
      ],
      preview: [
        'texte',
        `$ pip install fastapi uvicorn && uvicorn api:app
$ curl -X POST localhost:8000/predire -H "Content-Type: application/json" -d '{"achats":1,"jours_sans_achat":45}'
{"risque":0.75}`,
      ],
      explain: [
        'Pydantic refuse les valeurs négatives avant le calcul.',
        'La fonction renvoie un score entre 0 et 1.',
        'La documentation interactive est disponible sur /docs.',
      ],
    },
    3: {
      intro: 'Promouvoir un nouveau modèle seulement s’il le mérite.',
      files: [
        [
          'promotion.py',
          'python',
          raw`MARGE = 0.01

def promouvoir(actuel, nouveau, donnees_ok):
    if not donnees_ok:
        return "refusé : contrôles de données en échec"
    if nouveau < actuel + MARGE:
        return "refusé : gain insuffisant"
    return "promu"

for cas in [(0.82, 0.85, True), (0.82, 0.825, True), (0.82, 0.90, False)]:
    print(cas, "->", promouvoir(*cas))`,
        ],
      ],
      preview: [
        'texte',
        `$ python promotion.py
(0.82, 0.85, True) -> promu
(0.82, 0.825, True) -> refusé : gain insuffisant
(0.82, 0.9, False) -> refusé : contrôles de données en échec`,
      ],
      explain: [
        'Les données sont vérifiées avant la performance.',
        'Une marge évite de changer de modèle pour un gain négligeable.',
        'Le troisième cas montre qu’un bon score ne suffit pas.',
      ],
    },
  },
};
