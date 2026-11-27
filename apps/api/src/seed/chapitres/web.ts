import type { DomainChapters } from '../format.js';

export const web: DomainChapters = {
  BEGINNER: [
    [
      'Quand vous ouvrez un site, le navigateur (le client) demande une page à un serveur, puis l’affiche.',
      [
        'HTTP transporte les requêtes et les réponses ; le code 200 signale un succès, 404 une page absente.',
        'HTML donne la structure et le sens : titres, paragraphes, listes, liens, formulaires.',
        'CSS gère l’apparence : un sélecteur désigne des éléments, des propriétés les mettent en forme.',
        'Un formulaire associe chaque champ à une balise `<label>` pour rester accessible.',
      ],
      `Un formulaire de contact simple et sa mise en forme :

~~~html
<form action="/contact" method="post">
  <label for="email">Votre e-mail</label>
  <input id="email" name="email" type="email" required />
  <button type="submit">Envoyer</button>
</form>
<style>
  input { padding: 8px; border: 1px solid #999; border-radius: 6px; }
</style>
~~~`,
      'Créez la page de présentation d’une boutique : un titre, une image avec texte alternatif, une liste de produits et ce formulaire.',
      [
        [
          'Quel langage décrit la structure d’une page ?',
          'HTML',
          ['CSS', 'SQL'],
          'HTML structure, CSS met en forme.',
        ],
        [
          'Que signifie le code HTTP 404 ?',
          'La ressource demandée est introuvable',
          ['La requête a réussi', 'Le serveur redémarre'],
          '404 indique une adresse qui ne correspond à rien.',
        ],
      ],
    ],
    [
      'Un site responsive s’adapte à la largeur de l’écran : on conçoit d’abord pour le téléphone.',
      [
        'La balise `meta viewport` est indispensable sur mobile.',
        'Les media queries appliquent des règles à partir d’une certaine largeur.',
        'La grille Bootstrap découpe une ligne en 12 colonnes.',
        'Bootstrap fournit des composants prêts à l’emploi : boutons, cartes, barre de navigation.',
      ],
      `Trois cartes : empilées sur mobile, côte à côte dès les écrans moyens.

~~~html
<div class="container">
  <div class="row g-3">
    <div class="col-12 col-md-4"><div class="card card-body">Riz</div></div>
    <div class="col-12 col-md-4"><div class="card card-body">Café</div></div>
    <div class="col-12 col-md-4"><div class="card card-body">Vanille</div></div>
  </div>
</div>
~~~`,
      'Reproduisez la maquette d’une page d’accueil avec une barre de navigation et six cartes (2 colonnes sur tablette, 3 sur ordinateur).',
      [
        [
          'Combien de colonnes compte la grille Bootstrap ?',
          '12',
          ['10', '16'],
          'col-md-4 occupe donc un tiers de la ligne.',
        ],
        [
          'Que signifie « mobile first » ?',
          'On écrit d’abord le style des petits écrans',
          ['Le site n’existe que sur mobile', 'On teste uniquement sur téléphone'],
          'Les règles pour grands écrans viennent ensuite.',
        ],
      ],
    ],
    [
      'JavaScript rend la page vivante : il réagit aux actions et modifie le contenu affiché.',
      [
        '`const` pour une valeur qui ne change pas, `let` sinon.',
        'Le DOM est la représentation de la page que le script peut lire et modifier.',
        '`addEventListener` associe une fonction à un événement.',
        '`fetch` interroge un serveur sans recharger la page.',
      ],
      `Charger des produits au clic :

~~~js
const bouton = document.querySelector('#charger');
const liste = document.querySelector('#produits');

bouton.addEventListener('click', async () => {
  const reponse = await fetch('/api/produits');
  const produits = await reponse.json();
  for (const produit of produits) {
    const item = document.createElement('li');
    item.textContent = produit.nom;
    liste.append(item);
  }
});
~~~`,
      'Ajoutez un champ de recherche qui filtre la liste pendant la saisie.',
      [
        [
          'Quelle méthode écoute un clic ?',
          'addEventListener',
          ['querySelector', 'createElement'],
          'Elle abonne une fonction à l’événement.',
        ],
        [
          'Pourquoi préférer textContent à innerHTML pour une saisie ?',
          'Aucun code ne peut s’y injecter',
          ['C’est plus coloré', 'innerHTML n’existe pas'],
          'textContent affiche le texte tel quel.',
        ],
      ],
    ],
    [
      'Le back-end applique les règles de l’application et expose des données par une API.',
      [
        'Node.js exécute JavaScript sur le serveur ; Express gère les routes.',
        'Les verbes HTTP disent l’intention : GET lire, POST créer, PUT modifier, DELETE supprimer.',
        'Les échanges se font le plus souvent en JSON.',
        'Postman permet de tester une API avant d’avoir une interface.',
      ],
      `Une mini-API de produits :

~~~js
const express = require('express');
const app = express();
app.use(express.json());
const produits = [{ id: 1, nom: 'Vanille' }];

app.get('/api/produits', (req, res) => res.json(produits));

app.post('/api/produits', (req, res) => {
  if (!req.body.nom) return res.status(400).json({ erreur: 'Nom obligatoire' });
  const produit = { id: produits.length + 1, nom: req.body.nom };
  produits.push(produit);
  res.status(201).json(produit);
});

app.listen(3000);
~~~`,
      'Ajoutez la route qui supprime un produit et répond 404 s’il n’existe pas.',
      [
        ['Quel verbe HTTP crée une ressource ?', 'POST', ['GET', 'DELETE'], 'GET lit, POST crée.'],
        [
          'Quel code répondre à des données invalides ?',
          '400',
          ['200', '301'],
          '400 signale une requête incorrecte.',
        ],
      ],
    ],
    [
      'Une base de données conserve les informations après l’arrêt de l’application.',
      [
        'Une table contient des lignes ; la clé primaire identifie chacune.',
        'SELECT lit, INSERT ajoute, UPDATE modifie, DELETE supprime.',
        'Une clause WHERE oubliée dans UPDATE ou DELETE touche toutes les lignes.',
        'Les requêtes paramétrées protègent contre l’injection SQL.',
      ],
      `Lire des produits depuis l’API avec MySQL :

~~~js
const [lignes] = await db.execute(
  'SELECT id, nom, prix FROM produits WHERE prix <= ?',
  [req.query.max],
);
res.json(lignes);
~~~

La valeur est transmise à part : elle ne peut pas modifier la requête.`,
      'Créez la table `commandes` et les routes pour en ajouter et en lister.',
      [
        [
          'Comment éviter l’injection SQL ?',
          'Utiliser des requêtes paramétrées',
          ['Coller la saisie dans la requête', 'Masquer les erreurs'],
          'Les paramètres ne sont jamais interprétés comme du SQL.',
        ],
        [
          'Que fait DELETE FROM produits sans WHERE ?',
          'Supprime toutes les lignes',
          ['Ne fait rien', 'Supprime la dernière ligne'],
          'Il faut toujours vérifier la condition.',
        ],
      ],
    ],
    [
      'Git garde l’historique du code ; le déploiement rend l’application accessible à tous.',
      [
        '`git add` prépare, `git commit` enregistre, `git push` envoie sur GitHub.',
        'Un fichier `.gitignore` écarte les secrets et les dossiers générés.',
        'Les mots de passe se placent dans des variables d’environnement.',
        'Le mini-projet réunit interface, API et base de données.',
      ],
      `Le premier envoi d’un projet :

~~~bash
git init
printf 'node_modules/\\n.env\\n' > .gitignore
git add .
git commit -m "Première version de la boutique"
git remote add origin https://github.com/mon-compte/boutique.git
git push -u origin main
~~~`,
      'Mini-projet : publiez une application qui liste, ajoute et supprime des produits.',
      [
        [
          'Où placer le mot de passe de la base ?',
          'Dans une variable d’environnement non versionnée',
          ['Dans le code poussé sur GitHub', 'Dans le fichier HTML'],
          'Un secret publié doit être considéré comme compromis.',
        ],
        [
          'Que fait git commit ?',
          'Enregistre un état du code dans l’historique',
          ['Publie le site', 'Supprime les fichiers'],
          'git push envoie ensuite les commits.',
        ],
      ],
    ],
  ],
  INTERMEDIATE: [
    [
      'TypeScript ajoute des types à JavaScript pour signaler les erreurs avant l’exécution.',
      [
        'Le compilateur déduit beaucoup de types : inutile de tout annoter.',
        'Une interface décrit la forme d’un objet.',
        'Une union (`A | B`) oblige à vérifier le cas avant usage.',
        'Un générique réutilise une fonction en conservant le type.',
      ],
      `~~~ts
interface Produit { id: number; nom: string; prix: number }
type Resultat<T> = { ok: true; donnees: T } | { ok: false; erreur: string };

function premier(produits: Produit[]): Resultat<Produit> {
  const [p] = produits;
  return p ? { ok: true, donnees: p } : { ok: false, erreur: 'Aucun produit' };
}
~~~`,
      'Typez le résultat d’une fonction qui cherche un produit par identifiant.',
      [
        [
          'Quand les types sont-ils vérifiés ?',
          'À la compilation',
          ['Uniquement en production', 'Par la base de données'],
          'Ils disparaissent ensuite du code exécuté.',
        ],
        [
          'Quel type oblige à vérifier avant usage ?',
          'unknown',
          ['any', 'string'],
          'unknown interdit toute opération non vérifiée.',
        ],
      ],
    ],
    [
      'React construit l’interface à partir de composants qui se redessinent quand leurs données changent.',
      [
        'Les propriétés entrent dans un composant ; l’état lui appartient.',
        '`useState` conserve une valeur ; `useEffect` synchronise avec l’extérieur.',
        'Chaque élément d’une liste a une clé stable.',
        'Le routeur associe une adresse à un écran.',
      ],
      `~~~tsx
function Compteur({ libelle }: { libelle: string }) {
  const [total, setTotal] = useState(0);
  return (
    <button onClick={() => setTotal((n) => n + 1)}>
      {libelle} : {total}
    </button>
  );
}
~~~`,
      'Créez une liste de tâches avec ajout, suppression et filtre « terminées ».',
      [
        [
          'Qu’est-ce qui déclenche un nouveau rendu ?',
          'Un changement d’état ou de propriétés',
          ['Une variable locale modifiée', 'Un commentaire'],
          'Seul React suit l’état et les propriétés.',
        ],
        [
          'À quoi sert la clé dans une liste ?',
          'Identifier chaque élément entre deux rendus',
          ['Chiffrer les données', 'Trier la liste'],
          'Une clé stable évite les affichages incohérents.',
        ],
      ],
    ],
    [
      'Une API structurée sépare les routes, les règles métier et l’accès aux données.',
      [
        'La route lit la requête et formate la réponse.',
        'Le service applique les règles ; il se teste seul.',
        'Toute entrée est validée par un schéma.',
        'Un gestionnaire d’erreurs unique donne des réponses cohérentes.',
      ],
      `~~~ts
const schema = z.object({ nom: z.string().min(2), prix: z.number().positive() });

router.post('/produits', async (req, res) => {
  const donnees = schema.parse(req.body);
  res.status(201).json(await produitService.creer(donnees));
});
~~~`,
      'Ajoutez la pagination à la liste des produits et documentez ses paramètres.',
      [
        [
          'Où valider les données reçues ?',
          'Côté serveur, à l’entrée de l’API',
          ['Seulement dans le navigateur', 'Après l’écriture en base'],
          'Le client peut être contourné.',
        ],
        [
          'Quel intérêt à séparer le service de la route ?',
          'Tester les règles sans HTTP',
          ['Ralentir l’API', 'Éviter la base'],
          'Le service ne dépend pas de la requête.',
        ],
      ],
    ],
    [
      'Authentifier, c’est vérifier qui parle ; autoriser, c’est vérifier ce qu’il peut faire.',
      [
        'Les mots de passe sont hachés avec bcrypt ou argon2.',
        'Un cookie HttpOnly protège le jeton de session des scripts.',
        'Chaque route vérifie les droits sur la ressource demandée.',
        'XSS, CSRF et injection sont les failles à connaître.',
      ],
      `~~~ts
const hash = await bcrypt.hash(motDePasse, 12);
res.cookie('session', jeton, { httpOnly: true, secure: true, sameSite: 'lax' });

if (commande.clientId !== utilisateur.id) {
  return res.status(404).end(); // on ne révèle pas son existence
}
~~~`,
      'Protégez une route d’administration et testez qu’un client ordinaire est refusé.',
      [
        [
          'Comment stocker un mot de passe ?',
          'Haché avec un algorithme lent',
          ['En clair', 'En base64'],
          'Le hachage ne se renverse pas.',
        ],
        [
          'Que protège HttpOnly ?',
          'Le cookie contre la lecture par un script',
          ['La base contre les pannes', 'Le mot de passe en base'],
          'Un script injecté ne peut pas le voler.',
        ],
      ],
    ],
    [
      'Prisma décrit les données dans un schéma et génère un client typé.',
      [
        'Les relations lient les modèles entre eux.',
        'Chaque changement de schéma produit une migration versionnée.',
        'Une transaction réunit des écritures qui doivent réussir ensemble.',
      ],
      `~~~ts
const commande = await db.$transaction(async (tx) => {
  await tx.produit.update({ where: { id }, data: { stock: { decrement: 1 } } });
  return tx.commande.create({ data: { produitId: id, clientId } });
});
~~~`,
      'Modélisez clients, commandes et lignes de commande, puis affichez le total par client.',
      [
        [
          'À quoi sert une migration ?',
          'Faire évoluer la base de façon reproductible',
          ['Sauvegarder les images', 'Compiler le front'],
          'Elle est versionnée avec le code.',
        ],
        [
          'Pourquoi une transaction ?',
          'Tout réussit ou rien n’est écrit',
          ['Pour accélérer l’affichage', 'Pour éviter les types'],
          'Elle préserve la cohérence.',
        ],
      ],
    ],
    [
      'Les tests automatisés vérifient que l’application se comporte comme prévu après chaque changement.',
      [
        'Un test unitaire vérifie une fonction isolée.',
        'Un test d’API appelle les routes avec une base de test.',
        'On teste le cas normal et le cas refusé.',
        'Le mini-projet assemble interface, authentification, API et tests.',
      ],
      `~~~ts
it('refuse un prix négatif', async () => {
  await request(app).post('/produits').send({ nom: 'Café', prix: -1 }).expect(400);
});
~~~`,
      'Mini-projet : une application de réservation avec connexion et au moins dix tests.',
      [
        [
          'Quelle base utiliser pour les tests ?',
          'Une base dédiée aux tests',
          ['La base de production', 'Aucune, jamais'],
          'Les tests écrivent et effacent des données.',
        ],
        [
          'Que tester en plus du cas normal ?',
          'Les refus et les données invalides',
          ['Rien d’autre', 'La couleur des boutons seulement'],
          'Les erreurs sont souvent les moins vérifiées.',
        ],
      ],
    ],
  ],
  ADVANCED: [
    [
      'La performance perçue se mesure : on corrige ce que les indicateurs désignent.',
      [
        'Web Vitals : LCP (affichage), INP (réactivité), CLS (stabilité).',
        'Le découpage du code charge les écrans à la demande.',
        'Les images sont dimensionnées et servies dans un format adapté.',
        'Le rendu côté serveur affiche le contenu plus tôt.',
      ],
      `~~~tsx
const Rapports = lazy(() => import('./Rapports'));

<Suspense fallback={<p>Chargement…</p>}>
  <Rapports />
</Suspense>
<img src="photo.webp" width="640" height="360" loading="lazy" alt="Boutique" />
~~~`,
      'Mesurez une page avec Lighthouse, corrigez le point le plus coûteux et comparez.',
      [
        [
          'Que mesure le LCP ?',
          'Le délai d’affichage du contenu principal',
          ['Le poids de la base', 'Le nombre de clics'],
          'Largest Contentful Paint.',
        ],
        [
          'Pourquoi fixer largeur et hauteur d’une image ?',
          'Éviter les décalages de mise en page',
          ['La rendre plus nette', 'La chiffrer'],
          'La place est réservée avant le chargement.',
        ],
      ],
    ],
    [
      'Une API lente vient souvent de la base : on profile avant d’optimiser.',
      [
        'EXPLAIN ANALYZE montre le plan et le temps réel d’une requête.',
        'Un index accélère la lecture et coûte à l’écriture.',
        'Redis met en cache ce qui est lu souvent, avec une expiration.',
        'Les traitements longs partent dans une file de tâches.',
      ],
      `~~~sql
EXPLAIN ANALYZE
SELECT * FROM commandes WHERE client_id = 42 ORDER BY creee_le DESC LIMIT 20;

CREATE INDEX commandes_client_date ON commandes (client_id, creee_le DESC);
~~~`,
      'Supprimez un problème « N+1 » dans la liste des commandes et mesurez le gain.',
      [
        [
          'Que montre EXPLAIN ANALYZE ?',
          'Le plan d’exécution et les temps réels',
          ['Les mots de passe', 'Le code du front'],
          'Il révèle les parcours complets de table.',
        ],
        [
          'Quelle difficulté pose un cache ?',
          'Invalider les données périmées',
          ['Augmenter la précision', 'Supprimer les index'],
          'Une expiration ou une invalidation est nécessaire.',
        ],
      ],
    ],
    [
      'Les tests de bout en bout rejouent les parcours importants dans un vrai navigateur.',
      [
        'Playwright cible les éléments par rôle et par texte.',
        'On couvre peu de parcours, mais les plus critiques.',
        'Chaque test crée ses données et ne dépend pas des autres.',
        'On attend un résultat visible plutôt qu’une durée fixe.',
      ],
      `~~~ts
test('un client passe commande', async ({ page }) => {
  await page.goto('/produits');
  await page.getByRole('button', { name: 'Ajouter au panier' }).first().click();
  await page.getByRole('link', { name: 'Panier' }).click();
  await expect(page.getByText('1 article')).toBeVisible();
});
~~~`,
      'Automatisez le parcours inscription, connexion et première commande.',
      [
        [
          'Que remplacer par une attente de résultat ?',
          'Les pauses de durée fixe',
          ['Les assertions', 'Les noms de tests'],
          'Les pauses fixes rendent les tests instables.',
        ],
        [
          'Pourquoi des tests indépendants ?',
          'Pour les exécuter dans n’importe quel ordre',
          ['Pour en écrire moins', 'Pour éviter le navigateur'],
          'Une dépendance cachée provoque des échecs aléatoires.',
        ],
      ],
    ],
    [
      'Un conteneur emporte l’application et ses dépendances ; la CI/CD automatise la livraison.',
      [
        'Un Dockerfile en plusieurs étapes produit une image légère.',
        'La CI lance tests et contrôles à chaque proposition de code.',
        'Le même artefact passe d’un environnement à l’autre.',
        'Tout déploiement prévoit un retour arrière.',
      ],
      `~~~yaml
name: ci
on: [pull_request]
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 24 }
      - run: npm ci
      - run: npm test
~~~`,
      'Ajoutez la construction de l’image et bloquez la fusion si les tests échouent.',
      [
        [
          'Quel est le rôle de la CI ?',
          'Vérifier automatiquement chaque changement',
          ['Écrire le code', 'Remplacer la base'],
          'Les erreurs sont détectées avant la fusion.',
        ],
        [
          'Pourquoi plusieurs étapes dans un Dockerfile ?',
          'N’embarquer que le nécessaire à l’exécution',
          ['Doubler la taille', 'Éviter les tests'],
          'Les outils de compilation restent hors de l’image finale.',
        ],
      ],
    ],
    [
      'En production, on doit savoir ce qui se passe et être prévenu quand cela se dégrade.',
      [
        'Des journaux structurés se filtrent facilement.',
        'Les métriques suivent trafic, erreurs et latence.',
        'Une alerte doit appeler une action.',
        'Les secrets sont gérés hors du code et renouvelables.',
      ],
      `~~~ts
logger.info({ requeteId, route: '/commandes', dureeMs: 182, statut: 201 }, 'requête traitée');
~~~

Aucun mot de passe, jeton ou donnée personnelle n’apparaît dans ce journal.`,
      'Définissez trois alertes utiles pour votre application et la réaction attendue.',
      [
        [
          'Que ne jamais journaliser ?',
          'Les secrets et mots de passe',
          ['La durée des requêtes', 'Le code de statut'],
          'Les journaux sont largement consultés.',
        ],
        [
          'Qu’est-ce qu’une bonne alerte ?',
          'Elle signale un problème qui demande d’agir',
          ['Elle sonne à chaque requête', 'Elle n’est lue par personne'],
          'Trop d’alertes finissent ignorées.',
        ],
      ],
    ],
    [
      'Le projet met en production une application complète, observable et réversible.',
      [
        'Préparer une liste de contrôle avant la mise en ligne.',
        'Déployer par un pipeline, jamais à la main.',
        'Vérifier la santé après déploiement et savoir revenir en arrière.',
      ],
      `Liste de contrôle : tests verts, sauvegarde de la base vérifiée, secrets configurés, point de santé \`/health\`, alerte active, procédure de retour arrière écrite.`,
      'Déployez votre application, provoquez une panne contrôlée et suivez la procédure de reprise.',
      [
        [
          'Que vérifier avant une mise en ligne ?',
          'Qu’une sauvegarde peut être restaurée',
          ['La couleur du terminal', 'Le nombre de fichiers'],
          'Une sauvegarde jamais testée ne garantit rien.',
        ],
        [
          'À quoi sert un point de santé ?',
          'Savoir si l’application répond correctement',
          ['Compter les utilisateurs', 'Compiler le code'],
          'Les outils de supervision l’interrogent.',
        ],
      ],
    ],
  ],
  EXPERT: [
    [
      'Une architecture est un ensemble de compromis choisis pour un contexte donné.',
      [
        'Un monolithe modulaire reste simple à exploiter.',
        'Les microservices apportent l’autonomie au prix de la complexité réseau.',
        'On découpe selon les domaines métier, pas selon les couches techniques.',
      ],
      `Boutique en ligne : un monolithe avec les modules *catalogue*, *commande* et *paiement*, chacun avec son interface publique. On n’extrait un service que lorsqu’un module doit évoluer ou monter en charge seul.`,
      'Découpez une application que vous connaissez en domaines et justifiez leurs frontières.',
      [
        [
          'Selon quoi découper les modules ?',
          'Les domaines métier',
          ['La première lettre des fichiers', 'La taille des écrans'],
          'Ce qui change ensemble reste ensemble.',
        ],
        [
          'Quel coût ajoutent les microservices ?',
          'La communication réseau et l’exploitation',
          ['La disparition des tests', 'Aucun'],
          'Chaque appel peut échouer ou ralentir.',
        ],
      ],
    ],
    [
      'Entre services, les données voyagent par appels ou par événements, avec des garanties différentes.',
      [
        'Un contrat d’API versionné évite les ruptures.',
        'Les événements découplent producteur et consommateur.',
        'Un message peut arriver deux fois : le traitement doit être idempotent.',
        'Le modèle « outbox » publie un événement avec la même transaction que la donnée.',
      ],
      `~~~sql
BEGIN;
INSERT INTO commandes (id, total) VALUES (101, 45000);
INSERT INTO outbox (type, contenu) VALUES ('commande.creee', '{"id":101}');
COMMIT;
~~~

Un relais publie ensuite les lignes de \`outbox\`.`,
      'Rendez idempotent un consommateur qui envoie un e-mail de confirmation.',
      [
        [
          'Pourquoi l’idempotence ?',
          'Un message peut être livré plusieurs fois',
          ['Pour supprimer les contrats', 'Pour éviter toute base'],
          'Le second traitement ne doit rien changer.',
        ],
        [
          'Que résout le modèle outbox ?',
          'Écrire la donnée et l’événement ensemble',
          ['Compresser les messages', 'Chiffrer le réseau'],
          'On évite une donnée sans événement, et l’inverse.',
        ],
      ],
    ],
    [
      'Un système résilient continue de rendre service quand un composant faiblit.',
      [
        'La réplication répartit la lecture et tolère les pannes.',
        'La limitation de débit protège des surcharges.',
        'Délais maximaux, reprises espacées et disjoncteurs évitent l’effet domino.',
        'Les tests de charge révèlent les limites avant les utilisateurs.',
      ],
      `~~~ts
const reponse = await fetch(url, { signal: AbortSignal.timeout(2000) });
~~~

Sans délai maximal, une dépendance lente finit par bloquer toutes les requêtes.`,
      'Écrivez un scénario de charge et identifiez le premier goulot d’étranglement.',
      [
        [
          'Que fait un disjoncteur logiciel ?',
          'Il suspend les appels vers un service défaillant',
          ['Il coupe le courant', 'Il duplique la base'],
          'Le service a le temps de se rétablir.',
        ],
        [
          'Pourquoi espacer les reprises ?',
          'Ne pas aggraver la surcharge',
          ['Pour perdre les messages', 'Pour allonger le code'],
          'Des reprises immédiates multiplient la charge.',
        ],
      ],
    ],
    [
      'Les objectifs de service disent quel niveau de qualité est attendu.',
      [
        'Un SLI mesure, un SLO fixe la cible.',
        'Le budget d’erreur arbitre entre nouveautés et fiabilité.',
        'Après un incident, une analyse sans blâme tire les leçons.',
      ],
      `SLO : 99,9 % des requêtes réussies sur 30 jours. Le budget d’erreur vaut 0,1 %, soit environ 43 minutes d’indisponibilité complète.`,
      'Définissez deux SLO pour un service et ce que vous faites quand le budget est épuisé.',
      [
        [
          'Qu’est-ce qu’un budget d’erreur ?',
          'La marge d’échec acceptée par l’objectif',
          ['Le salaire de l’équipe', 'Le prix des serveurs'],
          'Une fois consommé, la fiabilité devient prioritaire.',
        ],
        [
          'Que vise une analyse sans blâme ?',
          'Corriger le système plutôt que désigner un coupable',
          ['Cacher l’incident', 'Sanctionner'],
          'Les faits remontent mieux sans sanction.',
        ],
      ],
    ],
    [
      'La gouvernance garde les décisions lisibles et la dette technique maîtrisée.',
      [
        'Un ADR consigne le contexte, la décision et ses conséquences.',
        'La dette technique s’inventorie et se priorise.',
        'La revue d’architecture partage les risques tôt.',
      ],
      `~~~text
ADR 007 — File de messages pour les e-mails
Contexte : l'envoi ralentit la commande.
Décision : publier un événement, un service envoie l'e-mail.
Conséquences : envoi différé ; surveiller la file.
~~~`,
      'Rédigez l’ADR d’un choix récent, avec une option écartée et sa raison.',
      [
        [
          'Que contient un ADR ?',
          'Contexte, décision et conséquences',
          ['Le code complet', 'Les mots de passe'],
          'Il explique pourquoi, pas seulement quoi.',
        ],
        [
          'Comment traiter la dette technique ?',
          'L’inventorier et la prioriser selon son coût',
          ['L’ignorer', 'Tout réécrire d’un coup'],
          'On traite d’abord ce qui freine le plus.',
        ],
      ],
    ],
    [
      'L’étude de cas : proposer une architecture et la défendre.',
      [
        'Partir des besoins et des contraintes chiffrées.',
        'Comparer au moins deux options.',
        'Décrire les risques et le plan de migration.',
      ],
      `Cas : 5 000 commandes par jour, pics à midi, équipe de six personnes. Première proposition : monolithe modulaire, base répliquée, file de tâches pour les e-mails et les factures.`,
      'Soutenez votre dossier : diagrammes, objectifs de service, coûts et étapes.',
      [
        [
          'Par quoi commencer un dossier d’architecture ?',
          'Les besoins et contraintes',
          ['Le choix de l’outil à la mode', 'La charte graphique'],
          'L’architecture répond à un contexte.',
        ],
        [
          'Pourquoi comparer plusieurs options ?',
          'Montrer les compromis retenus',
          ['Allonger le document', 'Éviter de décider'],
          'La décision devient discutable et justifiée.',
        ],
      ],
    ],
  ],
};
