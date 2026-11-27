import type { DomainExamples } from './format.js';

const raw = String.raw;

export const webExamples: DomainExamples = {
  BEGINNER: {
    0: {
      intro: 'Un formulaire de contact complet : ouvrez le fichier dans votre navigateur.',
      files: [
        [
          'index.html',
          'html',
          raw`<!doctype html>
<html lang="fr">
  <head>
    <meta charset="utf-8" />
    <title>Contact</title>
    <style>
      body { font-family: sans-serif; padding: 16px; }
      label { display: block; margin-bottom: 4px; }
      input { padding: 8px; border: 1px solid #999; border-radius: 6px; }
      button { padding: 8px 16px; }
    </style>
  </head>
  <body>
    <h1>Contactez-nous</h1>
    <form action="/contact" method="post">
      <label for="email">Votre e-mail</label>
      <input id="email" name="email" type="email" required />
      <button type="submit">Envoyer</button>
    </form>
  </body>
</html>`,
        ],
      ],
      preview: [
        'html',
        '<style>body{font-family:sans-serif;padding:8px}label{display:block;margin-bottom:4px}input{padding:8px;border:1px solid #999;border-radius:6px}button{padding:8px 16px}</style><h1>Contactez-nous</h1><form><label for="e">Votre e-mail</label><input id="e" type="email"> <button type="button">Envoyer</button></form>',
      ],
      explain: [
        'La balise <label> est reliée au champ par for="email" : cliquer le texte place le curseur.',
        'type="email" et required font vérifier la saisie par le navigateur avant l’envoi.',
        'Le bloc <style> règle l’apparence sans toucher à la structure.',
      ],
    },
    1: {
      intro: 'Trois cartes empilées sur téléphone et côte à côte dès les écrans moyens.',
      files: [
        [
          'index.html',
          'html',
          raw`<!doctype html>
<html lang="fr">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css" rel="stylesheet" />
    <title>Produits</title>
  </head>
  <body>
    <div class="container py-3">
      <div class="row g-3">
        <div class="col-12 col-md-4"><div class="card card-body">Riz</div></div>
        <div class="col-12 col-md-4"><div class="card card-body">Café</div></div>
        <div class="col-12 col-md-4"><div class="card card-body">Vanille</div></div>
      </div>
    </div>
  </body>
</html>`,
        ],
      ],
      preview: [
        'html',
        '<style>body{font-family:sans-serif;padding:8px}.row{display:flex;flex-wrap:wrap;gap:12px}.card{flex:1 1 150px;border:1px solid #dee2e6;border-radius:6px;padding:16px}</style><div class="row"><div class="card">Riz</div><div class="card">Café</div><div class="card">Vanille</div></div>',
      ],
      explain: [
        'col-12 : chaque carte prend toute la largeur sur petit écran.',
        'col-md-4 : à partir de 768 px, chacune occupe 4 colonnes sur 12, donc un tiers.',
        'g-3 ajoute l’espace entre les cartes. Une connexion Internet charge Bootstrap.',
      ],
    },
    2: {
      intro: 'Charger une liste au clic. Les données sont simulées pour fonctionner sans serveur.',
      files: [
        [
          'index.html',
          'html',
          raw`<!doctype html>
<html lang="fr">
  <head><meta charset="utf-8" /><title>Produits</title></head>
  <body>
    <button id="charger">Charger les produits</button>
    <ul id="produits"></ul>
    <script src="app.js"></script>
  </body>
</html>`,
        ],
        [
          'app.js',
          'js',
          raw`// Simule la réponse d'un serveur.
function demanderProduits() {
  return Promise.resolve([{ nom: 'Riz' }, { nom: 'Café' }, { nom: 'Vanille' }]);
}

const bouton = document.querySelector('#charger');
const liste = document.querySelector('#produits');

bouton.addEventListener('click', async () => {
  const produits = await demanderProduits();
  liste.textContent = '';
  for (const produit of produits) {
    const item = document.createElement('li');
    item.textContent = produit.nom;
    liste.append(item);
  }
});`,
        ],
      ],
      preview: [
        'html',
        '<style>body{font-family:sans-serif;padding:8px}</style><button>Charger les produits</button><ul><li>Riz</li><li>Café</li><li>Vanille</li></ul><p><em>Après un clic sur le bouton.</em></p>',
      ],
      explain: [
        'addEventListener déclenche la fonction au clic.',
        'await attend la réponse sans bloquer la page.',
        'textContent insère du texte : aucun code ne peut s’y glisser.',
      ],
    },
    3: {
      intro: 'Une mini-API de produits avec Express.',
      files: [
        [
          'server.js',
          'js',
          raw`const express = require('express');
const app = express();
app.use(express.json());
const produits = [{ id: 1, nom: 'Vanille' }];

app.get('/api/produits', (req, res) => res.json(produits));

app.post('/api/produits', (req, res) => {
  if (!req.body?.nom) return res.status(400).json({ erreur: 'Nom obligatoire' });
  const produit = { id: produits.length + 1, nom: req.body.nom };
  produits.push(produit);
  res.status(201).json(produit);
});

app.listen(3000, () => console.log('API sur http://localhost:3000'));`,
        ],
        [
          'package.json',
          'json',
          raw`{
  "name": "mini-api",
  "scripts": { "start": "node server.js" },
  "dependencies": { "express": "^5.1.0" }
}`,
        ],
      ],
      preview: [
        'texte',
        `$ npm install && npm start
API sur http://localhost:3000

$ curl http://localhost:3000/api/produits
[{"id":1,"nom":"Vanille"}]

$ curl -X POST http://localhost:3000/api/produits -H "Content-Type: application/json" -d '{"nom":"Café"}'
{"id":2,"nom":"Café"}

$ curl -X POST http://localhost:3000/api/produits -H "Content-Type: application/json" -d '{}'
{"erreur":"Nom obligatoire"}`,
      ],
      explain: [
        'app.get répond à une lecture, app.post crée une ressource.',
        'express.json() transforme le corps de la requête en objet.',
        '201 confirme la création, 400 refuse une demande incomplète.',
      ],
    },
    4: {
      intro: 'Créer une table, la remplir puis lire les produits sous un prix donné.',
      files: [
        [
          'produits.sql',
          'sql',
          raw`DROP TABLE IF EXISTS produits;
CREATE TABLE produits (
  id INT PRIMARY KEY,
  nom VARCHAR(50) NOT NULL,
  prix INT NOT NULL
);

INSERT INTO produits (id, nom, prix) VALUES
  (1, 'Riz', 3000),
  (2, 'Café', 12000),
  (3, 'Vanille', 45000);

SELECT id, nom, prix FROM produits WHERE prix <= 15000 ORDER BY prix;`,
        ],
        [
          'api.js',
          'js',
          raw`// Extrait côté serveur : la valeur est transmise à part de la requête.
const [lignes] = await db.execute(
  'SELECT id, nom, prix FROM produits WHERE prix <= ?',
  [req.query.max],
);
res.json(lignes);`,
        ],
      ],
      preview: [
        'tableau',
        `| id | nom | prix |
| --- | --- | --- |
| 1 | Riz | 3000 |
| 2 | Café | 12000 |`,
      ],
      explain: [
        'PRIMARY KEY identifie chaque ligne, NOT NULL interdit une valeur vide.',
        'WHERE prix <= 15000 écarte la vanille.',
        'Le marqueur ? de api.js empêche toute injection SQL.',
      ],
    },
    5: {
      intro: 'Le premier envoi d’un projet sur GitHub.',
      files: [
        [
          'premier-envoi.sh',
          'bash',
          raw`git init -b main
printf 'node_modules/\n.env\n' > .gitignore
git add .
git commit -m "Première version de la boutique"
git remote add origin https://github.com/mon-compte/boutique.git
git push -u origin main`,
        ],
      ],
      preview: [
        'texte',
        `Initialized empty Git repository in boutique/.git/
[main (root-commit) 3f1c9a2] Première version de la boutique
 4 files changed, 86 insertions(+)
To https://github.com/mon-compte/boutique.git
 * [new branch]      main -> main`,
      ],
      explain: [
        '.gitignore est créé avant git add pour ne jamais enregistrer .env.',
        'commit enregistre un état ; push l’envoie sur le dépôt distant.',
        'Remplacez mon-compte par votre identifiant GitHub.',
      ],
    },
  },
  INTERMEDIATE: {
    0: {
      intro: 'Un résultat typé qui oblige à traiter le cas d’échec.',
      files: [
        [
          'produits.ts',
          'ts',
          raw`interface Produit { id: number; nom: string; prix: number }
type Resultat<T> = { ok: true; donnees: T } | { ok: false; erreur: string };

function premier(produits: Produit[]): Resultat<Produit> {
  const [p] = produits;
  return p ? { ok: true, donnees: p } : { ok: false, erreur: 'Aucun produit' };
}

for (const liste of [[{ id: 1, nom: 'Vanille', prix: 45000 }], []]) {
  const r = premier(liste);
  console.log(r.ok ? r.donnees.nom : r.erreur);
}`,
        ],
      ],
      preview: [
        'texte',
        `$ npx tsx produits.ts
Vanille
Aucun produit`,
      ],
      explain: [
        'Resultat<T> est une union : soit les données, soit une erreur.',
        'Le test r.ok rétrécit le type : r.donnees n’existe que si ok vaut true.',
        'Le générique <T> permet de réutiliser Resultat pour d’autres objets.',
      ],
    },
    1: {
      intro: 'Un composant avec son propre état.',
      files: [
        [
          'Compteur.tsx',
          'tsx',
          raw`import { useState } from 'react';

export function Compteur({ libelle }: { libelle: string }) {
  const [total, setTotal] = useState(0);
  return (
    <button onClick={() => setTotal((n) => n + 1)}>
      {libelle} : {total}
    </button>
  );
}

export default function App() {
  return <Compteur libelle="Ajouter" />;
}`,
        ],
      ],
      preview: [
        'html',
        '<style>body{font-family:sans-serif;padding:8px}button{padding:8px 16px}</style><button>Ajouter : 2</button><p><em>Après deux clics.</em></p>',
      ],
      explain: [
        'libelle est une propriété reçue, total est l’état du composant.',
        'setTotal avec une fonction part toujours de la dernière valeur.',
        'À essayer : npm create vite@latest, puis remplacer App.tsx par ce fichier.',
      ],
    },
    2: {
      intro: 'Une route qui valide les données avant de les accepter.',
      files: [
        [
          'server.mjs',
          'js',
          raw`import express from 'express';
import { z } from 'zod';

const schema = z.object({ nom: z.string().min(2), prix: z.number().positive() });
const app = express();
app.use(express.json());

app.post('/produits', (req, res) => {
  const resultat = schema.safeParse(req.body);
  if (!resultat.success) {
    return res.status(400).json({ champs: resultat.error.issues.map((i) => i.path[0]) });
  }
  res.status(201).json({ id: 1, ...resultat.data });
});

app.listen(3000);`,
        ],
      ],
      preview: [
        'texte',
        `$ npm install express zod && node server.mjs

$ curl -X POST localhost:3000/produits -H "Content-Type: application/json" -d '{"nom":"Café","prix":12000}'
{"id":1,"nom":"Café","prix":12000}

$ curl -X POST localhost:3000/produits -H "Content-Type: application/json" -d '{"nom":"C","prix":-1}'
{"champs":["nom","prix"]}`,
      ],
      explain: [
        'Le schéma décrit ce qui est accepté.',
        'safeParse ne lève pas d’exception : on choisit la réponse.',
        'La réponse 400 nomme les champs refusés.',
      ],
    },
    3: {
      intro: 'Hacher un mot de passe et vérifier le propriétaire d’une ressource.',
      files: [
        [
          'securite.mjs',
          'js',
          raw`import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

function hacher(motDePasse, sel = randomBytes(16)) {
  return { sel, hash: scryptSync(motDePasse, sel, 32) };
}
const verifier = (saisie, enregistre) =>
  timingSafeEqual(hacher(saisie, enregistre.sel).hash, enregistre.hash);

const compte = hacher('vanille-2026');
console.log('bon mot de passe :', verifier('vanille-2026', compte));
console.log('mauvais mot de passe :', verifier('azerty', compte));

const commande = { id: 7, clientId: 3 };
const statut = (utilisateur) => (commande.clientId === utilisateur.id ? 200 : 404);
console.log('propriétaire :', statut({ id: 3 }), '· autre client :', statut({ id: 4 }));`,
        ],
      ],
      preview: [
        'texte',
        `$ node securite.mjs
bon mot de passe : true
mauvais mot de passe : false
propriétaire : 200 · autre client : 404`,
      ],
      explain: [
        'Un sel aléatoire rend chaque hachage unique.',
        'scrypt est volontairement lent, ce qui freine les essais en masse.',
        'Répondre 404 à un autre client ne révèle pas que la commande existe.',
      ],
    },
    4: {
      intro: 'Une commande et la baisse du stock dans la même transaction.',
      files: [
        [
          'commande.ts',
          'ts',
          raw`const commande = await db.$transaction(async (tx) => {
  await tx.produit.update({ where: { id }, data: { stock: { decrement: 1 } } });
  return tx.commande.create({ data: { produitId: id, clientId } });
});`,
        ],
        [
          'schema.prisma',
          'prisma',
          raw`model Produit {
  id        Int        @id @default(autoincrement())
  nom       String
  stock     Int        @default(0)
  commandes Commande[]
}

model Commande {
  id        Int     @id @default(autoincrement())
  clientId  Int
  produit   Produit @relation(fields: [produitId], references: [id])
  produitId Int
}`,
        ],
      ],
      preview: [
        'tableau',
        `| Table | Avant | Après |
| --- | --- | --- |
| Produit.stock | 10 | 9 |
| Commande | 0 ligne | 1 ligne |`,
      ],
      explain: [
        'Le client tx exécute les deux écritures dans la transaction.',
        'Si la création échoue, le stock n’est pas diminué.',
        'schema.prisma décrit la relation entre commande et produit.',
      ],
    },
    5: {
      intro: 'Un test qui vérifie le refus d’un prix négatif, sans dépendance à installer.',
      files: [
        [
          'produits.test.mjs',
          'js',
          raw`import assert from 'node:assert/strict';
import { test } from 'node:test';

const valider = (produit) => (produit.prix > 0 ? 201 : 400);

test('accepte un prix positif', () => assert.equal(valider({ prix: 12000 }), 201));
test('refuse un prix négatif', () => assert.equal(valider({ prix: -1 }), 400));`,
        ],
      ],
      preview: [
        'texte',
        `$ node --test
✔ accepte un prix positif
✔ refuse un prix négatif
ℹ tests 2
ℹ pass 2
ℹ fail 0`,
      ],
      explain: [
        'On teste le cas normal et le cas refusé.',
        'assert.equal compare le résultat obtenu au résultat attendu.',
        'node --test trouve seul les fichiers qui finissent par .test.mjs.',
      ],
    },
  },
  ADVANCED: {
    0: {
      intro: 'Charger un écran seulement quand il est demandé.',
      files: [
        [
          'App.tsx',
          'tsx',
          raw`import { lazy, Suspense, useState } from 'react';

const Rapports = lazy(() => import('./Rapports'));

export default function App() {
  const [ouvert, setOuvert] = useState(false);
  return (
    <>
      <button onClick={() => setOuvert(true)}>Voir les rapports</button>
      {ouvert && (
        <Suspense fallback={<p>Chargement…</p>}>
          <Rapports />
        </Suspense>
      )}
    </>
  );
}`,
        ],
        [
          'Rapports.tsx',
          'tsx',
          raw`export default function Rapports() {
  return <h2>Ventes du mois : 128</h2>;
}`,
        ],
      ],
      preview: [
        'html',
        '<style>body{font-family:sans-serif;padding:8px}</style><button>Voir les rapports</button><h2>Ventes du mois : 128</h2><p><em>Le code des rapports n’est téléchargé qu’après le clic.</em></p>',
      ],
      explain: [
        'lazy place Rapports dans un fichier JavaScript séparé.',
        'Suspense affiche un message pendant le téléchargement.',
        'Le premier affichage pèse moins lourd.',
      ],
    },
    1: {
      intro: 'Mesurer une requête avant et après la création d’un index (PostgreSQL).',
      files: [
        [
          'index.sql',
          'sql',
          raw`DROP TABLE IF EXISTS commandes;
CREATE TABLE commandes (id serial PRIMARY KEY, client_id int, creee_le timestamp);
INSERT INTO commandes (client_id, creee_le)
SELECT (random() * 5000)::int, now() - random() * interval '365 days'
FROM generate_series(1, 200000);

EXPLAIN ANALYZE
SELECT * FROM commandes WHERE client_id = 42 ORDER BY creee_le DESC LIMIT 20;

CREATE INDEX commandes_client_date ON commandes (client_id, creee_le DESC);
ANALYZE commandes;

EXPLAIN ANALYZE
SELECT * FROM commandes WHERE client_id = 42 ORDER BY creee_le DESC LIMIT 20;`,
        ],
      ],
      preview: [
        'texte',
        `Avant l'index (extrait, les temps varient)
  Parallel Seq Scan on commandes
Execution Time: 12.4 ms

Après l'index
  Index Scan using commandes_client_date on commandes
Execution Time: 0.1 ms`,
      ],
      explain: [
        'Seq Scan lit toute la table ; Index Scan va droit aux lignes utiles.',
        'L’ordre des colonnes de l’index suit le filtre puis le tri.',
        'generate_series fabrique un volume suffisant pour voir l’écart.',
      ],
    },
    2: {
      intro: 'Un parcours d’achat testé dans un vrai navigateur.',
      files: [
        [
          'commande.spec.ts',
          'ts',
          raw`import { expect, test } from '@playwright/test';

test('un client ajoute un produit au panier', async ({ page }) => {
  await page.goto('/produits');
  await page.getByRole('button', { name: 'Ajouter au panier' }).first().click();
  await page.getByRole('link', { name: 'Panier' }).click();
  await expect(page.getByText('1 article')).toBeVisible();
});`,
        ],
      ],
      preview: [
        'texte',
        `$ npx playwright test
Running 1 test using 1 worker
  ✓ un client ajoute un produit au panier (1.2s)
  1 passed`,
      ],
      explain: [
        'Les éléments sont désignés par leur rôle et leur texte, comme le ferait une personne.',
        'toBeVisible attend le résultat sans pause fixe.',
        'Indiquez l’adresse de votre application dans baseURL.',
      ],
    },
    3: {
      intro: 'Les tests tournent à chaque proposition de code.',
      files: [
        [
          'ci.yml',
          'yaml',
          raw`name: ci
on: [pull_request]
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 24 }
      - run: npm ci
      - run: npm test`,
        ],
      ],
      preview: [
        'texte',
        `ci / test
  ✓ actions/checkout@v4
  ✓ actions/setup-node@v4
  ✓ npm ci
  ✓ npm test
Tous les contrôles ont réussi`,
      ],
      explain: [
        'Le fichier se place dans .github/workflows/.',
        'npm ci installe exactement les versions verrouillées.',
        'Un échec de npm test signale la proposition en rouge.',
      ],
    },
    4: {
      intro: 'Un journal structuré, facile à filtrer.',
      files: [
        [
          'journal.mjs',
          'js',
          raw`const journal = (message, contexte) =>
  console.log(JSON.stringify({ niveau: 'info', message, ...contexte }));

journal('requête traitée', { requeteId: 'a1b2', route: '/commandes', dureeMs: 182, statut: 201 });`,
        ],
      ],
      preview: [
        'texte',
        `$ node journal.mjs
{"niveau":"info","message":"requête traitée","requeteId":"a1b2","route":"/commandes","dureeMs":182,"statut":201}`,
      ],
      explain: [
        'Chaque ligne est un objet JSON : les outils filtrent par champ.',
        'requeteId relie les lignes d’une même requête.',
        'Aucun secret ni donnée personnelle n’est écrit.',
      ],
    },
  },
  EXPERT: {
    1: {
      intro: 'La commande et son évènement sont écrits ensemble (modèle outbox).',
      files: [
        [
          'outbox.sql',
          'sql',
          raw`DROP TABLE IF EXISTS commandes_o, outbox;
CREATE TABLE commandes_o (id int PRIMARY KEY, total int);
CREATE TABLE outbox (id serial PRIMARY KEY, type text, contenu text, publie boolean DEFAULT false);

BEGIN;
INSERT INTO commandes_o (id, total) VALUES (101, 45000);
INSERT INTO outbox (type, contenu) VALUES ('commande.creee', '{"id":101}');
COMMIT;

SELECT id, type, contenu, publie FROM outbox;`,
        ],
      ],
      preview: [
        'tableau',
        `| id | type | contenu | publie |
| --- | --- | --- | --- |
| 1 | commande.creee | {"id":101} | f |`,
      ],
      explain: [
        'Une seule transaction : jamais de commande sans évènement.',
        'Un relais lit les lignes non publiées puis les marque.',
        'Le consommateur doit accepter de recevoir deux fois le même message.',
      ],
    },
    2: {
      intro: 'Limiter l’attente d’un service lent.',
      files: [
        [
          'delai.mjs',
          'js',
          raw`import { createServer } from 'node:http';

const lent = createServer((_req, res) => setTimeout(() => res.end('ok'), 5000)).listen(0);
const url = 'http://localhost:' + lent.address().port;

const debut = Date.now();
try {
  await fetch(url, { signal: AbortSignal.timeout(2000) });
} catch (erreur) {
  console.log(erreur.name, 'après', Math.round((Date.now() - debut) / 1000), 's');
}
lent.closeAllConnections();
lent.close();`,
        ],
      ],
      preview: [
        'texte',
        `$ node delai.mjs
TimeoutError après 2 s`,
      ],
      explain: [
        'Le service simulé répond en 5 secondes.',
        'AbortSignal.timeout abandonne à 2 secondes.',
        'Sans délai maximal, les requêtes s’accumulent.',
      ],
    },
    4: {
      intro: 'Un enregistrement de décision d’architecture, à copier dans votre dépôt.',
      files: [
        [
          'adr-007.md',
          'markdown',
          raw`# ADR 007 - File de messages pour les e-mails

## Contexte
L'envoi d'e-mails ralentit la commande.

## Décision
Publier un évènement ; un service séparé envoie l'e-mail.

## Conséquences
Envoi différé de quelques secondes. La file doit être surveillée.`,
        ],
      ],
      preview: [
        'tableau',
        `| Rubrique | Contenu |
| --- | --- |
| Contexte | L'envoi d'e-mails ralentit la commande |
| Décision | File de messages et service d'envoi |
| Conséquences | Envoi différé, file à surveiller |`,
      ],
      explain: [
        'Le contexte explique pourquoi la question se pose.',
        'La décision tient en une phrase.',
        'Les conséquences disent ce qu’il faudra surveiller.',
      ],
    },
  },
};
