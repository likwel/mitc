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

Chaque chapitre contient au moins trois leçons : **Comprendre** (explications), **Exemple**
(avec un exercice) et **Test**. Leurs durées totalisent les heures du programme. Le texte se
trouve dans `apps/api/src/seed/chapitres/` (un fichier par domaine).

### Modules développés (ateliers)

Un module **développé** reçoit des ateliers entre « Comprendre » et « Exemple » : démonstrations
pas à pas, exercices corrigés, étude de cas et points à retenir, chacun avec son temps. Un seul
l'est pour l'instant, comme modèle : **Développement Web débutant, « Responsive design et
Bootstrap »** (4 h). Les 119 autres modules n'ont que leurs trois leçons : leur texte est loin de
couvrir leur durée.

Un fichier par module dans `apps/api/src/seed/modules/`, nommé
`<domaine>-<niveau>-<numéro du chapitre>.md` :

```text
=== @comprendre | 35              durée de la leçon « Comprendre »
=== Atelier 1 : titre | 60        un atelier
## 1. Première partie · 5 min     les temps des parties font la durée de la leçon
### Exercice 1 · titre            chaque exercice a son « ### Corrigé 1 »
=== @exemple | 30                 durée de « Exemple », et ce qui s'ajoute à sa suite
```

Les durées, test compris, doivent égaler celles du chapitre : la génération échoue sinon, et
`catalogue.test.ts` vérifie les temps et les corrigés. `npm run db:catalogue -- adresse` ajoute
les ateliers à une base existante, seulement si les leçons du module n'ont pas été retouchées ;
la progression est conservée. Les exemples de ces textes n'ont pas tous été exécutés : à faire
relire par un formateur.

### Classeurs d'exercices (fichiers Excel)

Une formation peut proposer un fichier à télécharger. **Data Analyst : Excel, SQL, Power BI et
Talend** (débutant) a son classeur `data-analyst-debutant.xlsx` : lien « Classeur d'exercices
(Excel) » en tête du lecteur, et lien dans l'exemple de chaque chapitre, avec les feuilles à
utiliser. Il est construit par l'API à la demande (jamais enregistré, identique à chaque
téléchargement) et réservé aux inscrits, au formateur et aux administrateurs :
`GET /api/courses/<formation>/files/<fichier>`.

| Feuille                         | Pour                                                                                                     |
| ------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `ventes`, `produits`, `clients` | Tableaux nommés (`ventes[montant]`) : 1 150 ventes de janvier à septembre 2026, 14 produits, 160 clients |
| `calendrier`                    | Table de dates pour Power BI (une ligne par jour)                                                        |
| `ventes_brutes`                 | Fichier à nettoyer (Power Query, Talend) : 8 types de défauts, chacun compté                             |
| `Ex 1.1`, `Ex 1.2`, `Ex 1.3`    | Les trois exercices d'Excel du cours                                                                     |
| `Résultats attendus`            | Réponse et méthode de chaque exercice des cinq modules, avec le tableau croisé attendu                   |
| `Projet`                        | Trame du mini-projet et liste de contrôle                                                                |

Les données sont fictives. Elles racontent l'histoire du mini-projet : les ventes du 3ᵉ trimestre
baissent, et Toamasina (rupture de café) porte l'essentiel de la baisse. Les formules de
« Résultats attendus » sont écrites en anglais dans le fichier (Excel les affiche dans sa langue)
avec leur résultat enregistré. Le code est dans `apps/api/src/features/resources/` ; ajouter un
classeur à une autre formation : le déclarer dans `resources.ts` et son lien dans `catalogue.ts`.
`npm run db:catalogue` ajoute le lien aux exemples restés tels que générés.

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
- Un module sans tarif prend le **taux horaire du formateur** (« Mes heures »). Ce taux sert
  aussi à calculer sa rémunération : il est public sur les formations qui affichent leur prix.
- S'il manque le tarif d'un seul module, le prix de la formation est « Non défini ».
- Le **prix par heure est masqué par défaut**. Le créateur l'active par formation ou pour tout
  son studio.

| Endroit                              | Prix par heure affiché                                                        | Prix par heure masqué (défaut)                                                    |
| ------------------------------------ | ----------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| Listes (catalogue, accueil, favoris) | Prix par heure                                                                | Aucun prix                                                                        |
| Fiche                                | Prix par heure, tarif de chaque module, total estimatif détaillé à la demande | À la demande : total estimatif et prix par heure ; rien s'ils ne sont pas définis |

- Sous le total estimatif, la fiche écrit « soit … Ar / heure » (« en moyenne » quand les modules
  n'ont pas le même tarif), que le prix par heure soit affiché ou non.
- Quand il est masqué, le tarif **de chaque module** n'est pas envoyé au navigateur (fiche,
  lecteur, salle de cours) et les listes ne reçoivent ni ne trient aucun prix.

### Temps facturé et montant à payer

- L'apprenant paie le **temps réellement passé** : pour chaque module, le temps chronométré × le
  tarif horaire du module (sinon celui du formateur). Le montant peut être **inférieur ou
  supérieur à l'estimation**, calculée sur la durée prévue.
- Le montant est **figé quand la formation est terminée** : les révisions ne sont pas facturées.
- Le temps court tant que le lecteur ou la salle de cours est ouvert et que la formation n'est pas
  en pause, même en arrière-plan (une séance dure 12 h au maximum). La plateforme ne détecte pas
  l'inactivité.
- Le temps qui n'est rattaché à aucun module n'est pas facturé. « Non défini » si un module
  travaillé n'a aucun tarif. Le montant suit les tarifs actuels.
- L'apprenant voit le temps écoulé, le montant facturé et ce qu'il reste à payer sur la fiche,
  dans « Mes formations » (badge « Heures et prix »), en tête du lecteur, en salle de cours et à la
  fin de la formation. Le formateur voit les mêmes chiffres.
- Les bandeaux au-dessus de la leçon sont **repliés par défaut**, dans le lecteur comme en salle
  de cours : la languette « Infos » les ouvre, ✕ les referme. Le choix est mémorisé par
  navigateur, séparément pour chacun. En salle, ce qui attend
  une action (demande de main, admission) reste affiché ; la languette passe à l'ambre quand le
  temps estimé du chapitre est atteint.

## Favoris et dossiers partagés

- Le cœur d'une formation la range dans un ou plusieurs **dossiers** (page « Favoris »).
- Le propriétaire invite une personne par **adresse e-mail**. Elle voit uniquement les
  formations de ce dossier, sans pouvoir le modifier ; une formation retirée du catalogue n'est
  plus montrée. Un compte apprenant peut suivre ces formations.
- La personne **sans compte doit s'inscrire** (avec l'adresse invitée, déjà remplie) : le dossier
  s'ouvre ensuite sans autre clic.
- Le lien d'invitation vaut 30 jours, pour un compte à l'adresse invitée seulement. Inviter à
  nouveau remplace le lien ; le propriétaire peut annuler ou retirer l'accès à tout moment.
- Les adresses des comptes ne sont pas vérifiées à l'inscription : l'accès repose sur la
  possession du lien **et** d'un compte à l'adresse invitée.

### Faire partir les e-mails

Sans serveur d'envoi, rien n'est envoyé : le lien s'affiche au propriétaire, avec un bouton qui
ouvre sa messagerie. Pour l'envoi automatique, ajouter dans `.env` (exemple Gmail, avec un
[mot de passe d'application](https://myaccount.google.com/apppasswords), sans espaces) :

```ini
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=votre.compte@gmail.com
SMTP_PASSWORD=motdepassedapplication
MAIL_FROM=Formeo <votre.compte@gmail.com>
APP_URL=https://adresse-publique-du-site
```

Puis **relancer `npm run dev`** et essayer :

```bash
npm run mail:test -- votre@adresse
```

- `APP_URL` est l'adresse écrite dans les liens. Sans elle, c'est `http://localhost:5180`, que
  seul cet ordinateur ouvre (l'interface le signale). Avec un tunnel, y mettre son adresse.
- Tout autre fournisseur SMTP convient ; `SMTP_URL` reste possible à la place de `SMTP_HOST`.

## Temps passé sur une formation

- Chaque passage sur une leçon est une **étape** enregistrée : début, fin, et ce qui l'a close
  (changement de leçon, pause, sortie de la formation, interruption faute de signal). Le lecteur
  et la salle de cours alimentent le même journal.
- Le **temps écoulé** additionne toutes les séances de la formation.
- Le **temps total final** est figé quand toutes les leçons sont terminées ; les révisions
  continuent d'augmenter le temps écoulé, sans le modifier.
- « Détail du temps » (fiche, lecteur, « Mes formations », et « Mes apprenants » pour le
  formateur et les administrateurs) donne les 100 dernières séances, le temps par leçon et les 100
  dernières étapes. Une séance passée au moins en partie dans la visio porte la marque « Visio »
  (suivie à partir de la migration `correction_temps` : les séances plus anciennes ne l'ont pas).
- Le temps compte tant que le lecteur est ouvert, même en arrière-plan : la plateforme ne mesure
  pas l'attention. La pause l'arrête.
- Les séances antérieures au suivi par étape comptent dans le temps écoulé, sous « Temps sans détail
  par leçon ». Le temps final des formations déjà terminées a été calculé à la mise à jour.

### Corriger la durée d'une séance (administrateurs)

Dans « Mes apprenants » → « Détail du temps » → « Séances », le crayon d'une séance permet d'en
changer la durée (heures et minutes, 12 h au maximum), avec un **motif obligatoire**.

- **La facturation suit** : le temps écoulé, le temps par chapitre et le montant dû changent. Pour
  une formation terminée, le temps final figé est ajusté aussi, sauf si la séance corrigée est une
  révision faite après la fin.
- Raccourcir retire le temps **à la fin** de la séance ; allonger l'ajoute à sa dernière étape.
- Une séance en cours ne se corrige pas, et la nouvelle fin ne peut pas être dans le futur. Rien
  n'empêche en revanche une séance allongée de chevaucher la suivante.
- Chaque correction est gardée (ancienne et nouvelle durée, motif, auteur, date) et visible par
  l'apprenant et le formateur.
- Les formateurs et les apprenants ne peuvent rien modifier.

### Ajouter une séance (administrateurs)

Au même endroit, « Ajouter une séance » saisit une séance passée d'un apprenant : **date et heure
de début**, durée (1 min à 12 h), **leçon travaillée** et motif.

- La séance est **facturée** au tarif du module de la leçon. Pour une formation terminée, elle ne
  l'est que si elle a commencé avant la fin.
- Elle doit être entièrement passée et ne chevaucher aucune séance de la même inscription (les
  autres formations de l'apprenant ne sont pas comparées). Une date antérieure à l'inscription est
  acceptée.
- Elle porte la marque « Ajoutée », avec son auteur et son motif, visibles par l'apprenant.
- Elle ne se supprime pas : pour l'annuler, ramener sa durée à zéro.

## Séances, notifications et visioconférence

- La fiche d'une formation affiche sa **chronologie** (heure de début et de fin de chaque
  chapitre, numéros de séance).
- Ouvrir le lecteur démarre le **chronomètre de séance** de l'apprenant (pause possible). La
  séance s'arrête à la fermeture du lecteur, ou après 150 s sans signal ; 12 h au maximum.
- La **pause est commune** au lecteur, à la salle de cours et à tous les onglets (visible en
  quelques secondes) : tant que l'apprenant ne reprend pas, aucune page ne relance le temps.
  **Quitter la salle de cours ou raccrocher met en pause** ; rejoindre la visio reprend. Une
  pause arrête aussi les séances en cours sur ses autres formations.
- Ouvrir la salle de cours d'une inscription marque ses notifications comme **vues**.
- Le formateur du cours est **notifié** avec le même chronomètre (délai de quelques secondes),
  puis à nouveau seulement après 15 minutes d'interruption. Il suit ses apprenants dans
  « Mes apprenants ».
- Le temps est aussi compté **par chapitre**. Quand il atteint la durée estimée (somme des
  leçons), une alerte propose de continuer ou de quitter, une fois par chapitre et par navigateur.
- En salle de cours, l'apprenant et le formateur voient le **même chronomètre** (séance, pause et
  chapitre de l'apprenant) ; seul l'apprenant le met en pause.
- La **visioconférence** (WebRTC) réunit le formateur et ses apprenants : micro, caméra,
  partage d'écran. Il y a **une salle par formation**, de 6 personnes au maximum. L'image et le
  son passent directement de navigateur à navigateur, sans enregistrement.
- Un apprenant qui arrive alors qu'un autre est déjà là attend que le formateur l'**admette**.
- La salle en direct passe par un **WebSocket** (`/api/calls/socket`), ouvert avec un ticket à
  usage unique. Les « Server-Sent Events » ne sont pas utilisés : les tunnels rapides Cloudflare
  ne les prennent pas en charge.
- **Coupures** : si seul le canal vers le serveur tombe, l'image et le son continuent. Le serveur
  garde la place 20 s et la reprise se fait sans refaire la liaison. Un canal muet est remplacé
  après 25 s, et les essais durent environ cinq minutes (immédiats au retour du réseau ou de la
  page). Une liaison vidéo interrompue est relancée, puis recréée ; la caméra ou le micro perdus
  sont redemandés. Un écran remplacé par un autre du même compte ne reprend pas sa place.
- **Autorisation de la caméra et du micro** : dès l'ouverture de la salle, avant de rejoindre,
  chacun voit son statut (autorisé, à autoriser, bloqué, non détecté, indisponible), sans que la
  question du navigateur apparaisse. Tant qu'un appareil est à autoriser, bloqué, **non détecté** ou
  indisponible, une **fenêtre** le dit à l'ouverture (« Plus tard » la ferme jusqu'à la prochaine
  ouverture). Son bouton « Autoriser », puis « Réessayer » une fois l'appareil branché ou libéré,
  agit dans cette même fenêtre, qui change de sujet et se ferme quand tout fonctionne. Son bouton
  « Autoriser » pose la question et essaie les appareils, puis les referme. Le statut suit les changements faits dans le navigateur et les
  branchements. En appel, il ne s'affiche que si un appareil manque ; autorisé dans le
  navigateur, celui-ci rejoint l'appel sans raccrocher. Quelques navigateurs ne signalent pas le
  changement : utiliser « Activer » ou « Vérifier à nouveau ».
- **L'appel survit aux pages** : une fois la visio rejointe, changer de page (leçon, catalogue,
  paramètres…) ne raccroche pas. La vidéo suit alors en **petite fenêtre**, comme un appel
  WhatsApp : son bouton ramène à la salle de cours, sans refaire la liaison. Seuls « Raccrocher »,
  une déconnexion, ou la fermeture ou le rechargement de l'onglet y mettent fin. Quitter la salle
  met toujours le chronomètre de l'apprenant en pause ; il reprend au retour dans la salle.
- **Vidéo détachable** (boutons posés sur l'image, pendant l'appel) :
  - **Détacher** : la vidéo flotte dans la page, **au premier plan** (au-dessus de la messagerie
    et des notes ; seules les fenêtres de dialogue la recouvrent). On la glisse par sa barre « Visio » et on l'étire
    par son coin, à la souris, au doigt ou aux flèches du clavier. Elle reste visible en
    disposition « Leçon ».
  - **Autre fenêtre** (ordinateur) : à poser par exemple sur un second écran, déplaçable et
    redimensionnable. Sur Chrome et Edge, elle **reste au premier plan**, même au-dessus des
    autres applications (Document Picture-in-Picture) ; ailleurs (Firefox, Safari), c'est une
    fenêtre ordinaire que le navigateur ne laisse pas au premier plan : elle passe derrière dès
    qu'on clique ailleurs. Elle est à autoriser si le navigateur la bloque. Elle reste ouverte quand on change de page, se ferme à la fin de
    l'appel, et **la fermer ne raccroche pas** : la vidéo revient dans la page.
  - Détachée, la vidéo garde micro, caméra, main et raccrocher ; le **partage d'écran** reste
    dans la page. Le son ne s'interrompt pas en détachant ou en rattachant.

### Essayer avec un tunnel

Un tunnel donne une adresse en HTTPS, nécessaire à la caméra sur un autre appareil. Dans les deux
cas, `npm run dev` doit tourner dans un autre terminal.

**Adresse provisoire** (sans compte Cloudflare, elle change à chaque lancement) :

```bash
npm run tunnel:rapide   # cloudflared tunnel --protocol http2 --url http://localhost:5180
```

Ajouter l'adresse affichée à `server.allowedHosts` dans `apps/web/vite.config.ts`.

### Adresse fixe avec Cloudflare Tunnel : https://formeo.serasera.net

> **Avant de mettre en ligne.** Sur `npm run dev`, la page de connexion propose la **connexion en
> un clic aux comptes de démonstration, administrateur compris**, et leur mot de passe `formeo123`
> est écrit dans ce dépôt. À une adresse fixe, n'importe qui peut donc tout administrer. Protéger
> l'adresse avec Cloudflare Access (ci-dessous) **avant** de lancer le tunnel, ou changer ces mots
> de passe et ne servir que la version construite (`npm run build && npm start`, port 4100).

La configuration est dans `cloudflared/formeo.yml` (déjà prête, sans secret) et le nom d'hôte est
déjà dans `allowedHosts`. Le domaine `serasera.net` doit être géré par Cloudflare.

**1. Une seule fois, sur l'ordinateur qui héberge Formeo :**

```bash
cloudflared tunnel login                 # ouvre le navigateur : choisir serasera.net
cloudflared tunnel create formeo         # identifiants dans ~/.cloudflared/<identifiant>.json
cloudflared tunnel route dns formeo formeo.serasera.net
```

Si la dernière commande répond qu'un enregistrement existe déjà : le vérifier dans
dash.cloudflare.com → `serasera.net` → **DNS** → **Records** (nom `formeo`). S'il ne sert à rien
d'autre, le supprimer et relancer, ou forcer le remplacement :

```bash
cloudflared tunnel route dns --overwrite-dns formeo formeo.serasera.net
```

**2. À chaque utilisation :**

```bash
npm run dev       # terminal 1
npm run tunnel    # terminal 2 : cloudflared tunnel --config cloudflared/formeo.yml --protocol http2 run
```

Contrôles utiles :

```bash
cloudflared tunnel --config cloudflared/formeo.yml ingress validate   # la configuration
cloudflared tunnel info formeo                                        # les connexions ouvertes
```

**3. Dans `.env`**, puis relancer `npm run dev` :

```bash
APP_URL=https://formeo.serasera.net   # adresse écrite dans les e-mails d'invitation
TRUST_PROXY=1                         # la limite des essais de connexion suit chaque visiteur
```

**4. Protéger l'accès (dash.cloudflare.com, recommandé).** Les libellés peuvent varier un peu :

1. **Zero Trust** → **Access controls** → **Applications** → **Create new application**.
2. Choisir **Self-hosted** (ou « Self-hosted and private »).
3. Nom `Formeo` ; adresse publique : sous-domaine `formeo`, domaine `serasera.net`.
4. Ajouter une règle **Allow** : **Include** → **Emails**, la liste des personnes autorisées.
5. Enregistrer. Chaque visiteur reçoit alors un code par e-mail avant de voir le site ; les
   personnes invitées à un dossier doivent aussi être dans la liste.

**Variante : tunnel géré depuis le tableau de bord** (à la place de l'étape 1, sans fichier) :

1. **Networking** → **Tunnels** → **Create Tunnel**, nom `formeo`.
2. **Setup Environment** : Linux, puis copier la commande qui contient le jeton.
3. Dans le tunnel, **Routes** → **Add route** → **Published application** : **Hostname**
   `formeo` + `serasera.net`, **Service URL** `http://localhost:5180`, **Add route**. Vérifier
   ensuite dans **DNS** que `formeo` pointe vers `<identifiant>.cfargotunnel.com`.
4. Lancer `cloudflared tunnel --protocol http2 run --token <JETON>`. Le jeton est un secret : ne
   pas le mettre dans le dépôt.

Choisir l'une des deux méthodes, pas les deux.

### Relais TURN (visio entre deux réseaux)

Le message « La liaison directe ne s'établit pas… Un relais TURN est alors nécessaire » signifie
que les deux navigateurs ne peuvent pas se joindre directement : c'est courant en 4G et derrière
les pare-feux d'entreprise. Un tunnel Cloudflare n'y change rien (il ne transporte que le site,
pas l'image ni le son). Il faut un **relais TURN**.

**Relais géré par Cloudflare** (recommandé) :

1. dash.cloudflare.com → **Realtime** → **TURN Server** → créer une clé.
2. Copier **tout de suite** les deux valeurs : l'identifiant de la clé et son secret (le secret
   n'est montré qu'une fois).
3. Les ajouter à `.env` (jamais dans le dépôt) :

   ```bash
   CLOUDFLARE_TURN_KEY_ID=<identifiant de la clé>
   CLOUDFLARE_TURN_KEY_API_TOKEN=<secret de la clé>
   ```

4. `npm run turn:test`, puis relancer `npm run dev` et rejoindre la visio à nouveau.

Le secret reste sur le serveur : l'API demande des identifiants de 24 h, les réutilise, et ne les
donne qu'aux participants de l'appel. Si Cloudflare ne répond pas, l'appel continue avec le seul
STUN. Seule la vidéo qui ne peut pas passer en direct emprunte le relais. Il est payant au volume
au-delà d'une part gratuite : vérifier le tarif et la part gratuite sur la page de Cloudflare.

**Autre relais** : `TURN_URL`, `TURN_USERNAME` et `TURN_CREDENTIAL` (voir `.env.example`). Un
relais hébergé chez soi doit avoir une adresse publique et des ports ouverts.

Points à prévoir en production :

| Sujet               | À faire                                                                               |
| ------------------- | ------------------------------------------------------------------------------------- |
| HTTPS               | Obligatoire pour la caméra et le micro (hors `localhost`, donc aussi en réseau local) |
| Réseaux restrictifs | Relais TURN **nécessaire** (4G, entreprise) : voir « Relais TURN »                    |
| STUN                | Par défaut le serveur public de Google, modifiable avec `STUN_URL`                    |
| Plusieurs instances | Les salons d'appel sont en mémoire : une seule instance d'API                         |
| Mandataire inverse  | Laisser passer le WebSocket (`Upgrade`) sur `/api/calls/socket`                       |

## Paramètres du compte

- La page « Paramètres » (menu du compte) permet de modifier le **nom**, la présentation,
  l'adresse e-mail (mot de passe demandé), le **mot de passe** et la **photo de profil**.
- Changer de mot de passe ferme les connexions ouvertes sur les autres appareils.
- La photo est recadrée au centre et réduite à 256 px par le navigateur, puis enregistrée en base
  (200 Ko au maximum ; JPEG, PNG ou WebP). Elle est servie par une adresse aléatoire, publique
  comme le nom qu'elle accompagne.

## Règlements des apprenants

La plateforme **enregistre** les règlements reçus ; elle n'encaisse rien.

- **Page « Règlements »** (formateurs et administrateurs, `/studio/reglements`) : facturé,
  encaissé, impayé, avances et trop-perçus ; encaissements des six derniers mois et par moyen de
  paiement ; saisie d'un règlement ; comptes filtrables (« Impayés », « Non soldés ») avec
  recherche ; 100 derniers règlements, annulables.
- **Saisie** pour un module ou pour toute la formation : montant, date, moyen, référence. Aussi
  depuis « Mes apprenants ».
- Tant que la formation est en cours, on peut encaisser **d'avance** jusqu'à l'estimation (ou
  jusqu'au facturé s'il la dépasse). Terminée, on n'encaisse que le facturé ; ce qui a été payé en
  plus apparaît comme **trop-perçu**.
- Une erreur **s'annule** : la ligne reste dans l'historique et ne compte plus.
- Un règlement sur toute la formation couvre d'abord le facturé, dans l'ordre du programme.
- Situations : **Impayé** (du temps facturé n'est pas réglé), **À jour**, **Soldé**, « Tarif non
  défini ».
- La fenêtre **« Mes paiements »** montre à l'apprenant l'estimation, le facturé, l'écart, le
  détail prévu et réalisé de chaque module et l'historique, sans pouvoir les modifier.

## Modifier les leçons

Le studio, la fiche d'une formation (icône sur chaque leçon) et la salle de cours (formateur,
nouvel onglet) ouvrent l'**éditeur Markdown** : boutons de mise en forme, raccourcis Ctrl+B, I
et K, insertion d'un exemple avec aperçu, affichage « Écrire », « Aperçu » ou les deux. Quitter
avec des changements demande confirmation. Une salle de cours ouverte affiche aussitôt la leçon
enregistrée.

## Salle de cours et PDF

- **Salle de cours** (`/visio/<inscription>`) : la visio et la leçon côte à côte. Pendant
  l'appel, **tout le monde voit le même passage** : leçon, défilement, onglets des exemples,
  pointeur et texte surligné. La page prend la hauteur du plus petit écran présent ; sur petit
  écran, elle est réduite plutôt que remise en forme. En bas, le bandeau « Fin de la zone
  partagée » est toujours affiché, y compris après une coupure du serveur ou de l'appel.
- **Reprise** : la salle se rouvre sur la dernière leçon travaillée, à la même hauteur. Chaque
  personne a son repère (la lecture dans le lecteur de leçons compte aussi pour l'apprenant) ;
  le formateur reprend au plus récent entre le sien et celui de l'apprenant, et ses lectures ne
  déplacent pas l'apprenant. Un lien depuis une leçon ouvre cette leçon.
- **Caméra coupée ou inaccessible** : la photo (ou les initiales) et le nom remplacent l'image,
  et un repère signale un micro coupé.
- **À deux** (un apprenant et son formateur) : chacun agit sur la page et l'autre le voit.
- **À plusieurs apprenants** : le formateur mène. Un apprenant **lève la main** pour faire
  défiler, changer de leçon, ouvrir un onglet ou répondre au test ; le formateur accorde, refuse
  ou reprend, à une seule personne à la fois, en temps réel.
- Sans la main, choisir une leçon (liste ou flèches) la **propose** : si le formateur accepte,
  tout le monde y va et l'apprenant mène la page.
- **Discussion** : le bouton rond en bas à droite ouvre une messagerie entre les personnes
  présentes dans la salle. Les messages restent en mémoire, **sans être enregistrés**, tant que
  quelqu'un est connecté, et sont **rendus à qui revient**. Ils s'effacent quand tout le monde a
  quitté (30 s plus tard si la dernière personne a été coupée). Un apprenant qui vient pour la
  première fois ne lit pas les échanges tenus avec un autre avant son arrivée. Quand quelqu'un
  écrit, les autres voient « … est en train d'écrire », même panneau fermé.
- **Profils** : un clic sur un nom (salle de cours, discussion, listes des apprenants et des
  règlements, comptes de l'administration, formateur sur la fiche d'une formation) ouvre une
  fenêtre avec la photo, la présentation et un aperçu des formations liées, sans adresse e-mail.
  Un formateur qui publie des formations est visible de tous. Un apprenant n'est visible que de
  lui-même, de ses formateurs (leurs seules formations, avec son avancement), des
  administrateurs et des participants de la même séance en direct (la formation commune, sans
  avancement).
- **Main levée et partage d'écran** : l'apprenant a un bouton « Lever la main » à côté du micro,
  même à deux (le formateur est prévenu et répond « Vu »), et un bouton de partage d'écran.
  La plupart des navigateurs de téléphone et de tablette **ne permettent pas** le partage
  d'écran : le bouton l'explique.
- **Ardoise** (icône crayon) : elle remplit la place de la leçon, avec un fond au choix (points,
  quadrillage, lignes, uni).
  - **Écrire** à la main (stylo ou surligneur) ou **au clavier**. Un texte se déplace (le
    glisser, ou sa poignée pendant la saisie), s'agrandit en tirant son coin, et change de taille,
    de couleur, de graisse et d'écriture (manuscrite, simple, code). Un appui le corrige.
  - **Formes** pour les schémas et les algorithmes : rectangle, carré, rond, ellipse, début/fin,
    décision, entrée/sortie, triangle, ligne et flèche. Déplacées, redimensionnées, remplies,
    dupliquées, recolorées et annotées avec « Choisir et déplacer ».
  - **Deux gommes** : manuelle (efface en frottant) et de forme entière. « Annuler » (Ctrl + Z)
    et « Rétablir » (Ctrl + Maj + Z) portent sur ses propres gestes.
  - **Défilement et zoom** : molette ou pavé tactile (Ctrl + molette pour zoomer), outil main,
    barre d'espace, deux doigts sur écran tactile, barres de défilement, « Voir tout ». En salle,
    les autres suivent ; sans la main, chacun peut regarder ailleurs.
  - **Raccourcis** : V choisir, H main, P stylo, S surligneur, T texte, E et R gommes.
  - **Pages** : un onglet chacune (12 au plus), renommable et supprimable.
  - **Fichiers** : la page s'enregistre dans un fichier `.ardoise.json`, réimportable dans un
    nouvel onglet, ou se télécharge en image PNG.
  - En salle, tout est partagé en direct avec les mêmes droits que la page de la leçon, puis
    **effacé à la fin de la séance** (et au redémarrage du serveur). Hors appel, l'ardoise est
    conservée dans le navigateur de l'appareil.
- **Mes notes** (salle de cours et lecteur) : carnet personnel par formation, enregistré
  automatiquement, que seul son auteur peut lire ; téléchargeable en Markdown.
- **Tests en direct** : les réponses cochées et la correction se voient chez tous. Seul un
  apprenant qui a la main valide le test, pour lui-même. La validation compte comme dans le
  lecteur, que la visio soit rejointe ou non. L'état partagé est gardé en mémoire par l'API ; les
  scores sont en base.
- **Fin de leçon** : « Terminer et suivant » (ou « Terminer le chapitre et suivant ») valide la
  leçon et mène tout le monde à la suivante. L'apprenant la valide pour lui ; le **formateur**
  pour les apprenants présents dans la salle (hors de la salle : pour celui de la séance), avec
  une confirmation avant de terminer la formation. Personne ne valide un test à la place de
  l'apprenant : le formateur peut seulement passer à la suite.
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
- **Seul un compte apprenant suit une formation** : inscription, lecteur, tests, avis,
  chronomètre. Formateurs et administrateurs consultent les fiches, préparent leurs formations
  dans le studio et rejoignent la salle de cours de leurs apprenants. Les inscriptions d'un
  compte devenu formateur sont conservées mais fermées tant qu'il n'est pas redevenu apprenant.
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
  certificat**. Si oui, il est remis quand toutes les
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
