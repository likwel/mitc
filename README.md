# Formeo

Plateforme de formation : catalogue par domaine et par niveau, leçons et quiz, suivi de
progression, certificats vérifiables, studio formateur, suivi des heures et paiement des
formateurs.

| Partie            | Technologies                                                        |
| ----------------- | ------------------------------------------------------------------- |
| `apps/web`        | React, TypeScript, Vite, Tailwind CSS, TanStack Query, React Router |
| `apps/api`        | Node.js, TypeScript, Express, Prisma, PostgreSQL                    |
| `packages/shared` | Schémas de validation (Zod) et types communs au web et à l'API      |

## Démarrer

Il faut Node.js 22.12 ou plus récent (24 conseillé) et Docker.

```bash
npm install
npm run dev
```

`npm run dev` crée `.env` (avec un secret aléatoire), démarre PostgreSQL dans Docker,
applique les migrations, ajoute les données de démonstration si la base est vide, puis lance
l'ensemble :

- site : <http://localhost:5180>
- API : <http://localhost:4100/api>
- base : `localhost:5435`

### Comptes de démonstration (mot de passe `formeo123`)

| Adresse                  | Rôle           |
| ------------------------ | -------------- |
| `apprenant@formeo.local` | Apprenant      |
| `formateur@formeo.local` | Formateur      |
| `admin@formeo.local`     | Administrateur |

### Utiliser un autre PostgreSQL

Modifier `DATABASE_URL` dans `.env`. Docker n'est démarré que si l'adresse désigne la base
locale sur le port 5435.

## Commandes

| Commande                                       | Effet                                             |
| ---------------------------------------------- | ------------------------------------------------- |
| `npm run dev`                                  | Tout démarrer en développement                    |
| `npm test`                                     | Tests de l'API (base `formeo_test`) et du web     |
| `npm run typecheck`                            | Vérification des types                            |
| `npm run build` puis `npm start`               | Production : l'API sert aussi le site             |
| `npm run db:migrate -- --name ma_modification` | Créer une migration après avoir modifié le schéma |
| `npm run db:studio`                            | Parcourir la base (Prisma Studio)                 |
| `npm run db:down`                              | Arrêter PostgreSQL (les données sont conservées)  |
| `npm run format`                               | Mettre le code en forme                           |

## Organisation

```
apps/api/
  prisma/              schéma et migrations
  src/features/        auth, catalog, learning, studio, admin (routes + services)
  src/middleware/      session, protection CSRF, erreurs
  src/seed/            données de démonstration
  tests/               tests d'intégration
apps/web/src/
  pages/               un fichier par écran (studio/ pour les formateurs)
  components/          en-tête, cartes, quiz, éléments communs
  lib/                 appels d'API, mise en forme
packages/shared/src/   règles de validation et types partagés
```

## Identité visuelle

| Élément                                                               | Emplacement                             |
| --------------------------------------------------------------------- | --------------------------------------- |
| Couleurs du logo (violet `#653a93`, indigo `#454e9d`, bleu `#3556a3`) | `apps/web/src/index.css`, bloc `@theme` |
| Logo vectoriel animé (`<Logo>`, `<LogoMark animated live>`)           | `apps/web/src/components/Logo.tsx`      |
| Apparition au défilement, compteurs, confettis                        | `apps/web/src/components/motion.tsx`    |
| Notifications et fenêtre de confirmation                              | `Toast.tsx`, `ConfirmDialog.tsx`        |
| Couleur et icône de chaque catégorie                                  | `apps/web/src/lib/categories.ts`        |

Toutes les animations sont coupées quand le système demande de réduire les animations.
Raccourcis : `/` pour chercher, `←` et `→` pour changer de leçon.

## Formations

Cinq domaines (Développement Web, Data Analyst, Data Engineer, IA générative, IA pour la Data
Science), chacun avec une formation par niveau : débutant, intermédiaire, avancé, expert.

| Fichier (`apps/api/src/seed/`)                            | Contenu                                                   |
| --------------------------------------------------------- | --------------------------------------------------------- |
| `formations-debutant.ts`                                  | Les 5 modules du syllabus                                 |
| `formations-intermediaire.ts`, `-avance.ts`, `-expert.ts` | Programmes proposés, **à valider**                        |
| `catalogue.ts`                                            | Tarif (12 000 Ar/h par module), déroulement et évaluation |

Les aide-mémoire (« Tous les essentiels », en fin des leçons « Comprendre ») sont dans
`apps/api/src/seed/essentiels/`, une ligne `notion :: à retenir`.

### Cours détaillés

Chaque leçon « Comprendre » contient l'introduction du chapitre, **le cours** (une explication
et des exemples pour chaque notion de l'aide-mémoire), des **exercices d'application**, leurs
**corrigés**, puis l'aide-mémoire. Le texte est dans `apps/api/src/seed/cours/`, un fichier par
formation :

```text
=== 2                  chapitre 2
@ Nom de la notion     identique à celui de l'aide-mémoire
Explication.
> exemple (code ou formule)
? Énoncé d'un exercice
= Corrigé
```

Les tests vérifient qu'aucune notion n'est oubliée. Ces textes sont une **proposition à faire
relire par un formateur** ; leurs exemples n'ont pas été exécutés.

**Cours et tests se correspondent** : sous chaque notion, la ligne « À retenir » est la définition
que le test fait reconnaître, et la bonne réponse de chaque question rédigée figure mot pour mot
dans le cours du chapitre (dans la formation pour le test final). `catalogue.test.ts` échoue
sinon : en ajoutant une question, ajouter la phrase qui l'enseigne. Un test écrit dans le studio
n'est pas contrôlé.

Avant de modifier les textes d'une version déjà importée, enregistrer les empreintes SHA-256 des
leçons générées dans `seed/versions/` : l'import ne remplace que les leçons restées identiques à
une version connue (`lecons-v1.json` : première version des cours).

Chaque chapitre contient trois leçons : **Comprendre** (explications), **Exemple** (avec un
exercice) et **Test**. Leurs durées totalisent les heures du programme. Le texte se trouve dans
`apps/api/src/seed/chapitres/` (un fichier par domaine).

### Exemples : Aperçu, Code et fichiers

Les exemples avec du code sont dans `apps/api/src/seed/exemples/`. Chacun donne les fichiers,
l'aperçu du résultat et une explication ligne à ligne. Le lecteur les présente en deux onglets,
**Aperçu** et **Code**, et chaque fichier peut être copié ou téléchargé pour un essai sur le poste
de l'apprenant. Un chapitre sans code n'a pas d'onglets.

Dans le contenu d'une leçon (modifiable dans le studio), la syntaxe est :

````markdown
```sql fichier=produits.sql
SELECT nom FROM produits;
```

```apercu
| nom |
| --- |
| Riz |
```
````

`~~~apercu html` affiche une page, `~~~apercu texte` une sortie de console. L'aperçu est écrit
avec l'exemple : modifier le code ne le recalcule pas.

### Tests de chapitre

Un test de chapitre pose deux questions rédigées à la main, puis **une question par notion** des
essentiels du chapitre (`seed/questions.ts`). Les tests sont donc longs (35 questions pour Excel
débutant). Après un échec, les réponses justes restent cochées. Le studio permet de raccourcir ou
de réécrire un test ; l'import ne touche plus un test modifié.

Sur une base existante, ajouter les formations manquantes et compléter les chapitres restés à
leur état initial (un chapitre modifié à la main n'est pas touché) :

```bash
npm run db:deploy -w @formeo/api   # après une mise à jour du code
npm run db:catalogue -- formateur@formeo.local
```

Après l'import, les formations se modifient dans le studio.

## Listes, recherche et affichage

- **Catalogue** : recherche, filtre par domaine et niveau, tri (popularité, date, note, titre,
  niveau, prix de l'heure, durée).
- **Niveaux** : la couleur de fond des couvertures et des pastilles dit le niveau (sarcelle,
  bleu, violet, orange) ; l'icône dit le domaine (`lib/levels.ts`).
- **Mes formations** : recherche, état (en cours, à commencer, terminées), niveau, domaine, tri,
  affichage en grille ou en liste. La suite se charge en défilant, 12 par 12.
- **Studio** : recherche (titre, domaine, niveau, état) et 8 formations par page.
- Toutes les listes déroulantes permettent de chercher (`SearchSelect.tsx`).
- Les rangées trop larges pour l'écran défilent avec des flèches (`ScrollRow.tsx`).

## Tarifs

- Le tarif est **horaire, par participant et par module** (studio, onglet « Programme »).
- Un module sans tarif prend le **taux horaire du formateur** (« Mes heures »). Ce taux, qui
  sert aussi à calculer sa rémunération, devient donc visible sur la fiche de ces modules.
- S'il manque le tarif d'un seul module, le prix de la formation est « Non défini ».
- La fiche affiche le prix par heure (une fourchette si les modules diffèrent), le tarif de
  chaque module et, à la demande, le **prix total estimatif** détaillé.
- Les **listes** (catalogue, accueil, favoris) n'affichent pas le prix par défaut. Le créateur
  l'active par formation ou pour tout son studio. Un prix masqué n'est pas envoyé au navigateur
  dans les listes et ne compte pas dans le tri par prix ; il reste public sur la fiche.

## Favoris et dossiers partagés

- Le cœur d'une formation la range dans un ou plusieurs **dossiers** (page « Favoris »).
- Le propriétaire invite une personne par **adresse e-mail**. Elle voit uniquement les
  formations de ce dossier, sans pouvoir le modifier ; une formation retirée du catalogue n'est
  plus montrée.
- Le lien d'invitation vaut 30 jours, pour un compte à l'adresse invitée seulement. Inviter à
  nouveau remplace le lien ; le propriétaire peut annuler ou retirer l'accès à tout moment.
- **Envoi des e-mails** : renseigner `SMTP_URL`, `MAIL_FROM` et `APP_URL` dans `.env` (voir
  `.env.example`). Sans serveur configuré, rien n'est envoyé : le lien s'affiche au
  propriétaire, avec un bouton qui ouvre sa messagerie.
- Les adresses des comptes ne sont pas vérifiées à l'inscription : l'accès repose sur la
  possession du lien **et** d'un compte à l'adresse invitée.

## Séances, notifications et visioconférence

- La fiche d'une formation affiche sa **chronologie** (heure de début et de fin de chaque
  chapitre, numéros de séance).
- Ouvrir le lecteur démarre le **chronomètre de séance** de l'apprenant (pause possible). La
  séance s'arrête à la fermeture du lecteur, ou après 150 s sans signal ; 12 h au maximum.
- Le formateur du cours est **notifié** avec le même chronomètre (délai de quelques secondes),
  puis à nouveau seulement après 15 minutes d'interruption. Il suit ses apprenants dans
  « Mes apprenants ».
- Le temps est aussi compté **par chapitre**. Quand il atteint la durée estimée (somme des
  leçons), une alerte propose de continuer ou de quitter, une fois par chapitre et par navigateur.
- En salle de cours, l'apprenant et le formateur voient le **même chronomètre** (séance, pause et
  chapitre de l'apprenant) ; seul l'apprenant le met en pause.
- L'apprenant et son formateur peuvent s'appeler en **visioconférence** (WebRTC) : micro,
  caméra, partage d'écran. L'appel passe directement entre les deux navigateurs, sans
  enregistrement.

Points à prévoir en production :

| Sujet               | À faire                                                                               |
| ------------------- | ------------------------------------------------------------------------------------- |
| HTTPS               | Obligatoire pour la caméra et le micro (hors `localhost`, donc aussi en réseau local) |
| Réseaux restrictifs | Ajouter un relais TURN (`TURN_URL`, voir `.env.example`)                              |
| STUN                | Par défaut le serveur public de Google, modifiable avec `STUN_URL`                    |
| Plusieurs instances | Les salons d'appel sont en mémoire : une seule instance d'API                         |

## Salle de cours et PDF

- **Salle de cours** (`/visio/<inscription>`) : la visio et la leçon côte à côte. La page a la
  même mise en page sur les deux écrans ; celui qui présente (le formateur par défaut) impose
  la leçon et le défilement, et montre son pointeur et le texte qu'il surligne. L'autre peut
  « Prendre la main » ou lire librement puis « Suivre à nouveau ». Pendant l'appel, sur petit
  écran, la page est réduite plutôt que remise en forme.
- **Tests en direct** : seul l'apprenant répond ; le formateur voit les réponses se cocher puis
  la correction. La validation compte comme dans le lecteur, que la visio soit rejointe ou non.
  L'état partagé est gardé en mémoire par l'API ; les scores sont en base.
- **Fin de leçon** : « Terminer et suivant » (ou « Terminer le chapitre et suivant ») valide la
  leçon de l'apprenant et mène à la suivante ; qui clique prend la main, l'autre suit. Le
  formateur avance sans rien valider, et un test doit être réussi avant d'être terminé.
- **Navigation** : choix de la leçon et d'une section avec recherche, disposition « Leçon »,
  « Les deux » ou « Visio » (masquer la vidéo ne coupe pas le son), vidéo en plein écran.
  Hors appel, la page s'ajuste aux petits écrans.
- **PDF** : après avoir terminé la formation, l'apprenant télécharge le support complet
  (essentiels, exemples, tests **avec corrigés**). Le formateur du cours et les
  administrateurs y ont accès à tout moment.

## Heures et paiement des formateurs

1. Le formateur indique son taux horaire dans « Mes heures ».
2. Il chronomètre ses séances (ou saisit une séance passée, signalée « saisie manuelle »).
3. Il confirme le montant et envoie le relevé ; les sessions ne sont plus modifiables.
4. Un administrateur enregistre le paiement (moyen et référence) ou refuse avec un motif.
5. Le formateur confirme la réception.

Le taux est figé au début de chaque session. Une session dure de 1 minute à 12 heures, deux
sessions ne peuvent pas se chevaucher, et personne ne valide son propre relevé. La plateforme
enregistre le paiement mais n'effectue aucun transfert d'argent.

## Rôles et règles

- L'inscription crée un **apprenant**. Un administrateur attribue le rôle de formateur depuis
  « Utilisateurs ».
- Un **formateur** ne voit et ne modifie que ses formations ; un administrateur les voit toutes.
- Publier exige une description et au moins une leçon. Retirer une formation du catalogue laisse
  l'accès aux inscrits.
- Le créateur et les administrateurs peuvent **suspendre** une formation : elle sort du catalogue
  et son contenu est fermé aux apprenants. Une suspension décidée par un administrateur ne peut
  être levée que par un administrateur.
- **Supprimer** place la formation dans la corbeille du studio : elle disparaît pour les
  apprenants, mais la progression et les certificats sont conservés, et elle peut être restaurée
  (par un administrateur seulement si c'est lui qui l'a supprimée). L'**effacement définitif**
  n'est possible que depuis la corbeille, pour une formation sans aucun inscrit.
- Un quiz est réussi à partir de 70 %. Les bonnes réponses ne sont envoyées qu'après réussite.
- Le créateur (ou un administrateur) choisit dans le studio si la formation **délivre un
  certificat**. Si oui, il est annoncé sur la fiche et dans le lecteur, remis quand toutes les
  leçons sont terminées, et vérifiable à l'adresse `/certificats/<code>`. Si non, il n'apparaît
  plus dans la formation ; les certificats déjà remis restent vérifiables. En l'activant, les
  inscrits qui ont déjà terminé le reçoivent.

## Mise en production

1. Fournir `DATABASE_URL`, un `JWT_SECRET` neuf (32 caractères minimum) et `API_PORT`.
2. `npm ci && npm run build`
3. `npm run db:deploy -w @formeo/api`
4. `npm start`

Placer un mandataire inverse HTTPS devant l'application et régler `TRUST_PROXY=1` pour que la
limite de tentatives de connexion porte sur l'adresse réelle des visiteurs. Le cookie de session
exige HTTPS en production (`COOKIE_SECURE=false` seulement pour un essai en HTTP).

Les comptes de démonstration sont refusés en production (le catalogue s’importe avec
`npm run db:catalogue`). Pour désigner le premier
administrateur, s'inscrire sur le site puis exécuter :

```sql
UPDATE users SET role = 'ADMIN' WHERE email = 'vous@exemple.mg';
```

## Pas encore inclus

Paiement en ligne des participants, feuilles de présence et notes, e-mails de confirmation et de
mot de passe oublié, vérification des adresses e-mail, téléversement de fichiers (les vidéos sont
référencées par leur adresse).
