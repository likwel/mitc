=== @comprendre | 35

=== Atelier 1 : le responsive pas à pas | 60
**Objectif :** transformer une page figée en page lisible sur téléphone, tablette et ordinateur, en CSS seul.

**Matériel :** un éditeur (VS Code), un navigateur et ses outils de développement (touche F12, puis Ctrl + Maj + M pour simuler un téléphone).

**Mise en situation.** Une petite coopérative de vanille d’Antalaha vous confie sa page de présentation. Elle a été écrite pour un grand écran. Sur téléphone, le texte est minuscule, la photo dépasse et il faut faire défiler de côté. Or la plupart de ses acheteurs locaux la consultent sur mobile.

## 1. Observer le problème · 5 min

Créez un dossier `vanille`, puis le fichier suivant. Ouvrez-le et activez la simulation d’un téléphone de 360 pixels de large.

```html fichier=avant.html
<!doctype html>
<html lang="fr">
  <head>
    <meta charset="utf-8" />
    <title>Coopérative Vanille d’Antalaha</title>
    <style>
      body {
        font-family: Arial, sans-serif;
        margin: 0;
      }
      .page {
        width: 1100px;
        margin: 0 auto;
      }
      .produits {
        width: 1100px;
        overflow: hidden;
      }
      .produit {
        float: left;
        width: 340px;
        margin-right: 20px;
        border: 1px solid #ccc;
      }
      img {
        width: 1100px;
      }
    </style>
  </head>
  <body>
    <div class="page">
      <h1>Vanille d’Antalaha</h1>
      <img src="https://picsum.photos/id/292/1100/300" alt="Épices sur une table" />
      <div class="produits">
        <div class="produit">
          <h2>Gousses noires</h2>
          <p>Séchées au soleil, 16 à 18 cm.</p>
        </div>
        <div class="produit">
          <h2>Poudre</h2>
          <p>Gousses entières moulues finement.</p>
        </div>
        <div class="produit">
          <h2>Extrait</h2>
          <p>Macération lente, sans arôme ajouté.</p>
        </div>
      </div>
    </div>
  </body>
</html>
```

Notez ce que vous voyez avant de lire la suite. Vous devriez constater trois défauts :

| Symptôme              | Cause dans le code                                                                                            |
| --------------------- | ------------------------------------------------------------------------------------------------------------- |
| Tout est minuscule    | Il manque la balise `meta viewport` : le téléphone imagine un écran d’environ 980 pixels, puis réduit la page |
| Défilement horizontal | `.page`, `.produits` et `img` ont une largeur fixe de 1 100 pixels                                            |
| Colonnes illisibles   | Les trois cartes restent côte à côte quelle que soit la largeur                                               |

**À retenir :** une largeur en pixels fixes est la première suspecte quand une page déborde.

## 2. La balise viewport · 6 min

Le **viewport** est la zone dans laquelle le navigateur dessine la page. Sur un téléphone, sans indication, le navigateur utilise un viewport virtuel large (souvent 980 px) pour que les anciens sites restent entiers à l’écran, au prix d’un texte illisible.

Ajoutez cette ligne dans `head`, juste après `meta charset` :

```html
<meta name="viewport" content="width=device-width, initial-scale=1" />
```

- `width=device-width` : la largeur de dessin est celle de l’appareil (360 px sur notre téléphone simulé) ;
- `initial-scale=1` : aucun zoom au chargement.

Rechargez. Le texte a une taille normale, mais le débordement est maintenant flagrant : c’est un progrès, le problème réel est visible.

**Erreur fréquente à éviter :** `user-scalable=no` ou `maximum-scale=1` interdit à la personne de zoomer. C’est un obstacle sérieux pour les malvoyants : n’ajoutez jamais ces réglages.

**Point sur les pixels.** Les « pixels CSS » ne sont pas les points physiques de l’écran. Un téléphone de 1 080 points physiques avec un rapport de 3 se comporte comme un écran de 360 pixels CSS. Vous raisonnez toujours en pixels CSS ; le rapport (`devicePixelRatio`) ne sert qu’à choisir des images assez nettes.

## 3. Des largeurs qui s’adaptent · 10 min

Une mise en page souple remplace « cette largeur exacte » par « au plus cette largeur ». Remplacez le style par celui-ci :

```css
*,
*::before,
*::after {
  box-sizing: border-box;
}
body {
  font-family: Arial, sans-serif;
  margin: 0;
  line-height: 1.5;
}
.page {
  max-width: 1100px;
  margin: 0 auto;
  padding: 0 1rem;
}
img {
  max-width: 100%;
  height: auto;
  display: block;
}
.produit {
  border: 1px solid #ccc;
  border-radius: 8px;
  padding: 1rem;
  margin-bottom: 1rem;
}
```

Ligne par ligne :

1. `box-sizing: border-box` : la largeur annoncée comprend le remplissage et la bordure. Sans elle, `width: 100%` plus `padding: 1rem` dépasse de 2 rem.
2. `max-width: 1100px` : la page occupe tout l’écran jusqu’à 1 100 px, puis s’arrête et se centre.
3. `padding: 0 1rem` : une marge intérieure évite que le texte touche les bords du téléphone.
4. `img { max-width: 100%; height: auto; }` : l’image rétrécit avec son conteneur, sans se déformer, et n’est jamais agrandie au-delà de sa taille réelle.

Retirez aussi les règles `float` et les largeurs de `.produits` : elles ne servent plus.

### Les unités à connaître

| Unité      | Relative à                                         | Usage conseillé                               |
| ---------- | -------------------------------------------------- | --------------------------------------------- |
| `px`       | rien (pixel CSS)                                   | bordures fines, ombres                        |
| `%`        | la taille du parent                                | largeurs de blocs                             |
| `rem`      | la taille du texte de la racine (16 px par défaut) | textes, marges, remplissages                  |
| `em`       | la taille du texte de l’élément                    | espacements qui suivent le texte d’un bouton  |
| `vw`, `vh` | 1 % de la largeur ou de la hauteur de la fenêtre   | grandes zones d’accueil                       |
| `ch`       | la largeur du chiffre 0                            | longueur de ligne lisible (`max-width: 65ch`) |

Pourquoi préférer `rem` au `px` pour le texte ? Une personne peut régler son navigateur sur un texte plus grand (20 px au lieu de 16). Avec `rem`, tout suit ; avec `px`, son réglage est ignoré.

Calcul à savoir faire de tête, racine à 16 px : `1rem` = 16 px, `0.875rem` = 14 px, `1.5rem` = 24 px, `3rem` = 48 px.

### Un titre fluide avec clamp()

```css
h1 {
  font-size: clamp(1.5rem, 1rem + 3vw, 2.75rem);
}
```

`clamp(minimum, valeur souhaitée, maximum)` : le titre grandit avec la fenêtre, sans jamais descendre sous 1,5 rem ni dépasser 2,75 rem. La partie `1rem +` conserve l’effet du zoom du navigateur.

## 4. Mobile first et points de rupture · 12 min

**Mobile first** signifie : écrire d’abord les styles du petit écran, sans condition, puis **ajouter** des règles à partir d’une largeur minimale.

```css
/* 1. Base : téléphone, une seule colonne */
.produits {
  display: grid;
  gap: 1rem;
  grid-template-columns: 1fr;
}

/* 2. À partir de la tablette : deux colonnes */
@media (min-width: 768px) {
  .produits {
    grid-template-columns: repeat(2, 1fr);
  }
}

/* 3. À partir de l’ordinateur : trois colonnes */
@media (min-width: 992px) {
  .produits {
    grid-template-columns: repeat(3, 1fr);
  }
}
```

Comment le navigateur lit-il ceci sur un écran de 800 px ? Il applique la base (une colonne), puis la première requête est vraie (800 ≥ 768) et donne deux colonnes ; la seconde est fausse (800 < 992). Résultat : deux colonnes.

| Largeur  | Base | `min-width: 768px` | `min-width: 992px` | Colonnes |
| -------- | ---- | ------------------ | ------------------ | -------- |
| 360 px   | oui  | non                | non                | 1        |
| 800 px   | oui  | oui                | non                | 2        |
| 1 200 px | oui  | oui                | oui                | 3        |

**L’ordre compte.** À spécificité égale, la dernière règle écrite gagne. Écrivez les requêtes de la plus petite à la plus grande ; l’ordre inverse donnerait deux colonnes sur un grand écran.

**Choisir un point de rupture.** Ne visez pas un modèle de téléphone précis. Élargissez la fenêtre et ajoutez une règle à la largeur où le contenu devient inconfortable. Les valeurs 576, 768, 992 et 1 200 px, reprises par Bootstrap, sont de bons repères.

Autres conditions utiles :

```css
@media (orientation: landscape) {
  /* appareil tenu à l’horizontale */
}
@media (hover: hover) {
  /* un pointeur peut survoler */
}
@media (prefers-reduced-motion: reduce) {
  * {
    animation: none;
    transition: none;
  }
}
@media print {
  nav {
    display: none;
  }
}
```

### Une grille sans aucune requête

```css
.produits {
  display: grid;
  gap: 1rem;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 16rem), 1fr));
}
```

Lecture : « mets autant de colonnes d’au moins 16 rem que la place le permet, et partage le reste ». `min(100%, 16rem)` évite le débordement sur un écran plus étroit que 16 rem.

## 5. Démonstration complète · 8 min

Voici la page corrigée. Comparez-la avec la vôtre, puis modifiez la largeur de la fenêtre.

```html fichier=apres.html
<!doctype html>
<html lang="fr">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Coopérative Vanille d’Antalaha</title>
    <style>
      *,
      *::before,
      *::after {
        box-sizing: border-box;
      }
      body {
        font-family: Arial, sans-serif;
        margin: 0;
        line-height: 1.5;
        color: #222;
      }
      .page {
        max-width: 70rem;
        margin: 0 auto;
        padding: 0 1rem 2rem;
      }
      h1 {
        font-size: clamp(1.5rem, 1rem + 3vw, 2.75rem);
      }
      img {
        max-width: 100%;
        height: auto;
        display: block;
        border-radius: 8px;
      }
      .produits {
        display: grid;
        gap: 1rem;
        margin-top: 1rem;
      }
      .produit {
        border: 1px solid #ddd;
        border-radius: 8px;
        padding: 1rem;
      }
      .produit h2 {
        margin-top: 0;
        font-size: 1.15rem;
      }
      @media (min-width: 768px) {
        .produits {
          grid-template-columns: repeat(2, 1fr);
        }
      }
      @media (min-width: 992px) {
        .produits {
          grid-template-columns: repeat(3, 1fr);
        }
      }
    </style>
  </head>
  <body>
    <main class="page">
      <h1>Vanille d’Antalaha</h1>
      <img src="https://picsum.photos/id/292/1100/300" alt="Épices sur une table" />
      <section class="produits">
        <article class="produit">
          <h2>Gousses noires</h2>
          <p>Séchées au soleil, 16 à 18 cm.</p>
        </article>
        <article class="produit">
          <h2>Poudre</h2>
          <p>Gousses entières moulues finement.</p>
        </article>
        <article class="produit">
          <h2>Extrait</h2>
          <p>Macération lente, sans arôme ajouté.</p>
        </article>
      </section>
    </main>
  </body>
</html>
```

Remarquez aussi le passage de `div` à `main`, `section` et `article` : la structure décrit le contenu, ce qui aide les lecteurs d’écran.

## 6. Exercices · 14 min

Faites chaque exercice avant de lire son corrigé.

### Exercice 1 · Trouver la fuite

Une page déborde de 40 px sur téléphone. Voici la règle suspecte. Expliquez le débordement et corrigez-le.

```css
.bandeau {
  width: 100%;
  padding: 0 20px;
  background: #eee;
}
```

### Exercice 2 · Convertir en unités relatives

La racine vaut 16 px. Convertissez en `rem` : 12 px, 20 px, 32 px, 40 px.

### Exercice 3 · Galerie progressive

Écrivez le CSS d’une galerie `.galerie` : 2 colonnes sur téléphone, 3 à partir de 600 px, 5 à partir de 1 000 px, avec 8 px entre les images, toutes carrées et recadrées sans déformation.

### Exercice 4 · Menu qui se replie

Une liste `ul.menu` doit s’afficher en colonne sur téléphone et en ligne à partir de 768 px, chaque lien offrant une zone tactile d’au moins 44 px de haut.

## 7. Corrigés et synthèse · 5 min

### Corrigé 1

Sans `box-sizing: border-box`, la largeur totale vaut 100 % + 20 px + 20 px. Deux corrections possibles : ajouter `box-sizing: border-box`, ou retirer `width: 100%` (un bloc occupe déjà toute la largeur de son parent). La seconde est la plus simple.

### Corrigé 2

12 px = `0.75rem` ; 20 px = `1.25rem` ; 32 px = `2rem` ; 40 px = `2.5rem`. On divise par 16.

### Corrigé 3

```css
.galerie {
  display: grid;
  gap: 0.5rem;
  grid-template-columns: repeat(2, 1fr);
}
.galerie img {
  width: 100%;
  aspect-ratio: 1;
  object-fit: cover;
}
@media (min-width: 600px) {
  .galerie {
    grid-template-columns: repeat(3, 1fr);
  }
}
@media (min-width: 1000px) {
  .galerie {
    grid-template-columns: repeat(5, 1fr);
  }
}
```

`aspect-ratio: 1` rend la case carrée ; `object-fit: cover` remplit la case en recadrant.

### Corrigé 4

```css
.menu {
  display: flex;
  flex-direction: column;
  list-style: none;
  margin: 0;
  padding: 0;
}
.menu a {
  display: block;
  min-height: 44px;
  padding: 0.75rem 1rem;
}
@media (min-width: 768px) {
  .menu {
    flex-direction: row;
    gap: 0.5rem;
  }
}
```

### Points essentiels

- La balise `meta viewport` est indispensable, sans interdire le zoom.
- `max-width` plutôt que `width` fixe ; images en `max-width: 100%`.
- Textes et espacements en `rem`.
- Styles de base pour le téléphone, puis `@media (min-width: …)` en ordre croissant.
- Un point de rupture se choisit quand le contenu en a besoin.

=== Atelier 2 : la grille Bootstrap | 50
**Objectif :** construire des mises en page à 12 colonnes qui changent selon l’écran, et savoir expliquer chaque classe utilisée.

**Mise en situation.** La coopérative veut maintenant une page catalogue : un bandeau, des filtres à gauche sur ordinateur, huit produits, puis un pied de page à trois zones. Vous disposez d’une journée : Bootstrap fournit la grille et les composants déjà testés sur de nombreux navigateurs.

## 1. Installer Bootstrap · 5 min

Le moyen le plus rapide pour apprendre est le CDN : deux lignes, aucun outil.

```html fichier=base.html
<!doctype html>
<html lang="fr">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Catalogue</title>
    <link
      href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css"
      rel="stylesheet"
    />
  </head>
  <body>
    <div class="container py-4">
      <h1>Catalogue</h1>
    </div>
    <script src="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/js/bootstrap.bundle.min.js"></script>
  </body>
</html>
```

- La feuille de style donne la grille, les composants et les classes utilitaires.
- Le script `bundle` n’est nécessaire que pour les composants interactifs (menu repliable, fenêtre, onglets).
- Dans un projet réel, on l’installe avec `npm install bootstrap` pour maîtriser la version et personnaliser les couleurs.

**Règle d’or :** placez votre propre feuille de style **après** celle de Bootstrap, pour que vos règles l’emportent. N’écrivez jamais dans les fichiers de Bootstrap.

## 2. Conteneur, ligne, colonne · 10 min

La grille repose sur trois niveaux, toujours emboîtés dans cet ordre :

```html
<div class="container">
  <!-- 1. le conteneur centre et borne la largeur -->
  <div class="row">
    <!-- 2. la ligne regroupe les colonnes -->
    <div class="col">A</div>
    <!-- 3. les colonnes portent le contenu -->
    <div class="col">B</div>
  </div>
</div>
```

### Les conteneurs

| Largeur de l’écran   | Préfixe | `.container` | `.container-fluid` |
| -------------------- | ------- | ------------ | ------------------ |
| moins de 576 px      | aucun   | 100 %        | 100 %              |
| à partir de 576 px   | `sm`    | 540 px       | 100 %              |
| à partir de 768 px   | `md`    | 720 px       | 100 %              |
| à partir de 992 px   | `lg`    | 960 px       | 100 %              |
| à partir de 1 200 px | `xl`    | 1 140 px     | 100 %              |
| à partir de 1 400 px | `xxl`   | 1 320 px     | 100 %              |

Il existe aussi `.container-md` : pleine largeur sous 768 px, largeur bornée au-dessus.

### Les colonnes

Une ligne est découpée en **12 parts**.

- `col` : les colonnes se partagent la place à égalité ;
- `col-4` : quatre douzièmes, soit un tiers ;
- `col-auto` : juste la largeur du contenu ;
- `col-md-4` : un tiers **à partir de** 768 px, pleine largeur en dessous.

```html
<div class="row">
  <div class="col-12 col-md-8">Contenu principal</div>
  <div class="col-12 col-md-4">Barre latérale</div>
</div>
```

Sur téléphone : deux blocs empilés (12 + 12). À partir de 768 px : côte à côte (8 + 4 = 12). Si la somme dépasse 12, la colonne en trop passe à la ligne suivante.

**C’est la logique mobile first :** `col-md-4` signifie « à partir de md », jamais « seulement sur md ».

### Lignes à nombre de colonnes fixé

```html
<div class="row row-cols-1 row-cols-sm-2 row-cols-lg-4">
  <div class="col">Produit 1</div>
  <div class="col">Produit 2</div>
  <div class="col">Produit 3</div>
  <div class="col">Produit 4</div>
</div>
```

La ligne décide pour toutes ses colonnes : 1 par ligne, 2 à partir de 576 px, 4 à partir de 992 px. C’est la solution la plus courte pour un catalogue.

## 3. Gouttières, alignement et ordre · 9 min

### Gouttières

La **gouttière** est l’espace entre les colonnes ; elle vaut 1,5 rem par défaut.

| Classe          | Effet                           |
| --------------- | ------------------------------- |
| `g-0`           | aucun espace                    |
| `g-2`           | 0,5 rem horizontal et vertical  |
| `g-3`           | 1 rem                           |
| `g-5`           | 3 rem                           |
| `gx-3` / `gy-3` | horizontal / vertical seulement |

Les gouttières se posent **sur la ligne** : `<div class="row g-3">`. Pour séparer des cartes empilées sur téléphone, `g-3` suffit : inutile d’ajouter des marges à chaque carte.

**Piège classique :** une ligne a des marges négatives qui compensent le remplissage des colonnes. Placée hors d’un conteneur, elle fait déborder la page. Une ligne vit dans un conteneur.

### Alignement

```html
<div class="row align-items-center justify-content-between" style="min-height: 8rem">
  <div class="col-auto">Logo</div>
  <div class="col-auto"><a class="btn btn-success" href="#">Commander</a></div>
</div>
```

- `align-items-start | center | end` : alignement vertical des colonnes ;
- `justify-content-start | center | between | around | end` : répartition horizontale quand les colonnes ne remplissent pas la ligne ;
- `align-self-end` : une seule colonne.

### Décaler et réordonner

- `offset-md-2` : laisse deux douzièmes vides à gauche. `col-md-8 offset-md-2` centre un bloc ; `col-md-8 mx-auto` aussi.
- `order-2 order-md-1` : change l’ordre visuel selon l’écran.

Attention : l’ordre de lecture au clavier et par les lecteurs d’écran reste celui du code. Gardez un code dont l’ordre a du sens.

## 4. Démonstration : la page catalogue · 10 min

Construisez la page en quatre étapes, en rechargeant après chacune.

1. Le conteneur et le titre.
2. La ligne principale : filtres (`col-lg-3`) et produits (`col-lg-9`).
3. À l’intérieur de la zone produits, une ligne `row-cols-1 row-cols-sm-2 row-cols-xl-4`.
4. Le pied de page à trois zones.

```html fichier=catalogue.html
<!doctype html>
<html lang="fr">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Catalogue · Vanille d’Antalaha</title>
    <link
      href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css"
      rel="stylesheet"
    />
  </head>
  <body>
    <div class="container py-4">
      <h1 class="mb-4">Catalogue</h1>
      <div class="row g-4">
        <aside class="col-12 col-lg-3">
          <div class="border rounded p-3">
            <h2 class="h5">Filtres</h2>
            <div class="form-check">
              <input class="form-check-input" type="checkbox" id="bio" />
              <label class="form-check-label" for="bio">Agriculture biologique</label>
            </div>
          </div>
        </aside>
        <main class="col-12 col-lg-9">
          <div class="row row-cols-1 row-cols-sm-2 row-cols-xl-4 g-3">
            <div class="col"><div class="border rounded p-3 h-100">Gousses noires</div></div>
            <div class="col"><div class="border rounded p-3 h-100">Gousses rouges</div></div>
            <div class="col"><div class="border rounded p-3 h-100">Poudre</div></div>
            <div class="col"><div class="border rounded p-3 h-100">Extrait</div></div>
            <div class="col"><div class="border rounded p-3 h-100">Sucre vanillé</div></div>
            <div class="col"><div class="border rounded p-3 h-100">Caviar de vanille</div></div>
            <div class="col"><div class="border rounded p-3 h-100">Coffret découverte</div></div>
            <div class="col"><div class="border rounded p-3 h-100">Pâte</div></div>
          </div>
        </main>
      </div>
      <footer class="row border-top mt-5 pt-3 text-center text-md-start">
        <div class="col-md-4">Antalaha, Madagascar</div>
        <div class="col-md-4">Livraison dans la région SAVA</div>
        <div class="col-md-4">contact@exemple.mg</div>
      </footer>
    </div>
  </body>
</html>
```

Vérifiez à 360, 800, 1 000 et 1 300 px : comptez les colonnes de produits (1, 2, 2, 4) et la position des filtres (au-dessus puis à gauche à partir de 992 px).

Pourquoi `h-100` sur les cartes ? Les colonnes d’une ligne ont déjà la même hauteur ; `h-100` fait remplir cette hauteur à la boîte intérieure, pour des bordures alignées.

## 5. Exercices · 11 min

### Exercice 1 · Prévoir avant d’essayer

Pour `<div class="col-6 col-md-4 col-xl-2">`, quelle fraction de la ligne occupe l’élément à 400 px, 900 px et 1 300 px ?

### Exercice 2 · Fiche produit

Écrivez la grille d’une fiche : la photo à gauche (5/12) et le texte à droite (7/12) à partir de 768 px ; sur téléphone, la photo au-dessus. Alignez verticalement au centre.

### Exercice 3 · Trois offres

Trois offres tarifaires s’empilent sur téléphone et sont côte à côte à partir de 992 px, espacées de 1 rem. Sur grand écran, l’ensemble ne dépasse pas 10 douzièmes et reste centré.

### Exercice 4 · Déboguer

Ce code déborde horizontalement. Pourquoi, et comment le corriger ?

```html
<body>
  <div class="row">
    <div class="col-md-6">A</div>
    <div class="col-md-6">B</div>
  </div>
</body>
```

## 6. Corrigés et synthèse · 5 min

### Corrigé 1

400 px : `col-6`, la moitié. 900 px : `col-md-4`, un tiers. 1 300 px : `col-xl-2`, un sixième.

### Corrigé 2

```html
<div class="container">
  <div class="row align-items-center g-4">
    <div class="col-md-5">
      <img class="img-fluid rounded" src="vanille.jpg" alt="Gousses de vanille liées par dix" />
    </div>
    <div class="col-md-7">
      <h1>Gousses noires</h1>
      <p>Botte de dix gousses, 16 à 18 cm.</p>
    </div>
  </div>
</div>
```

Sans classe pour le petit écran, chaque colonne prend 12/12 sous 768 px : la photo passe naturellement au-dessus.

### Corrigé 3

```html
<div class="container">
  <div class="row justify-content-center">
    <div class="col-xl-10">
      <div class="row row-cols-1 row-cols-lg-3 g-3">
        <div class="col">Découverte</div>
        <div class="col">Famille</div>
        <div class="col">Professionnel</div>
      </div>
    </div>
  </div>
</div>
```

### Corrigé 4

La ligne n’est pas dans un conteneur : ses marges négatives dépassent de l’écran. Entourez-la d’un `div class="container"` (ou `container-fluid`).

### Points essentiels

- `container` → `row` → `col`, toujours dans cet ordre.
- Douze parts par ligne ; un préfixe signifie « à partir de ».
- `row-cols-*` pour les catalogues, `g-*` pour les espaces.
- Une ligne hors conteneur fait déborder la page.

=== Atelier 3 : composants, utilitaires et accessibilité | 45
**Objectif :** assembler les composants prêts à l’emploi sans écrire de CSS, et rester accessible à tous.

**Mise en situation.** La page catalogue a sa structure. Il lui faut un menu repliable, des cartes produit, un message de livraison, une fenêtre de commande et un formulaire.

## 1. Les classes utilitaires · 10 min

Une classe utilitaire fait **une seule chose**. Les apprendre évite des dizaines de règles CSS.

### Espacements

La forme est `{propriété}{côté}-{taille}` :

- propriété : `m` (marge) ou `p` (remplissage) ;
- côté : `t` haut, `b` bas, `s` début, `e` fin, `x` gauche et droite, `y` haut et bas, rien pour les quatre ;
- taille : `0`, `1` (0,25 rem), `2` (0,5 rem), `3` (1 rem), `4` (1,5 rem), `5` (3 rem), `auto`.

`mt-3` : marge haute de 1 rem. `px-4` : remplissage gauche et droit de 1,5 rem. `mx-auto` : centre un bloc de largeur définie. Avec un préfixe : `py-3 py-md-5` agrandit l’espace sur grand écran.

### Affichage

| Classe              | Effet                                            |
| ------------------- | ------------------------------------------------ |
| `d-none`            | caché partout                                    |
| `d-none d-md-block` | caché sur téléphone, visible à partir de 768 px  |
| `d-md-none`         | visible seulement sous 768 px                    |
| `d-flex`            | boîte flexible                                   |
| `visually-hidden`   | invisible à l’écran, lu par les lecteurs d’écran |

`d-none` retire aussi l’élément aux lecteurs d’écran ; utilisez `visually-hidden` quand l’information doit rester disponible.

### Flexbox, texte et couleurs

```html
<div class="d-flex flex-column flex-sm-row justify-content-between align-items-sm-center gap-2">
  <h2 class="h4 mb-0">Panier</h2>
  <button class="btn btn-success">Payer</button>
</div>
<p class="text-center text-md-start text-body-secondary">Livraison en 48 h.</p>
<span class="badge text-bg-warning">Nouveau</span>
```

## 2. Barre de navigation repliable · 9 min

```html fichier=menu.html
<nav class="navbar navbar-expand-lg bg-body-tertiary">
  <div class="container">
    <a class="navbar-brand" href="#">Vanille d’Antalaha</a>
    <button
      class="navbar-toggler"
      type="button"
      data-bs-toggle="collapse"
      data-bs-target="#menu"
      aria-controls="menu"
      aria-expanded="false"
      aria-label="Ouvrir le menu"
    >
      <span class="navbar-toggler-icon"></span>
    </button>
    <div class="collapse navbar-collapse" id="menu">
      <ul class="navbar-nav ms-auto">
        <li class="nav-item">
          <a class="nav-link active" aria-current="page" href="#">Accueil</a>
        </li>
        <li class="nav-item"><a class="nav-link" href="#">Produits</a></li>
        <li class="nav-item"><a class="nav-link" href="#">Contact</a></li>
      </ul>
    </div>
  </div>
</nav>
```

Comment cela fonctionne :

1. `navbar-expand-lg` : liens en ligne à partir de 992 px, repliés en dessous ;
2. le bouton désigne la zone à ouvrir avec `data-bs-target="#menu"` : la valeur doit correspondre à l'`id` ;
3. le script Bootstrap lit ces attributs ; aucun JavaScript à écrire ;
4. `aria-expanded` est tenu à jour par Bootstrap, `aria-label` nomme un bouton sans texte.

**Le menu ne s’ouvre pas ?** Vérifiez dans l’ordre : le script `bootstrap.bundle.min.js` est chargé ; l'`id` et la cible sont identiques, `#` compris ; la console (F12) n’affiche pas d’erreur.

## 3. Cartes, alertes et fenêtres · 10 min

### Carte produit

```html
<div class="card h-100">
  <img src="gousses.jpg" class="card-img-top" alt="Botte de gousses de vanille" />
  <div class="card-body d-flex flex-column">
    <h3 class="card-title h5">Gousses noires</h3>
    <p class="card-text">Botte de dix, 16 à 18 cm.</p>
    <p class="fw-bold mt-auto">45 000 Ar</p>
    <button class="btn btn-success" data-bs-toggle="modal" data-bs-target="#commande">
      Commander
    </button>
  </div>
</div>
```

`mt-auto` dans une carte en colonne flexible pousse le prix et le bouton en bas : ils restent alignés d’une carte à l’autre.

### Alerte

```html
<div class="alert alert-info alert-dismissible fade show" role="status">
  Livraison offerte dès 100 000 Ar.
  <button type="button" class="btn-close" data-bs-dismiss="alert" aria-label="Fermer"></button>
</div>
```

Utilisez `role="alert"` seulement pour un message urgent : il interrompt la lecture d’écran.

### Fenêtre modale

```html
<div
  class="modal fade"
  id="commande"
  tabindex="-1"
  aria-labelledby="titre-commande"
  aria-hidden="true"
>
  <div class="modal-dialog modal-dialog-centered">
    <div class="modal-content">
      <div class="modal-header">
        <h2 class="modal-title h5" id="titre-commande">Votre commande</h2>
        <button
          type="button"
          class="btn-close"
          data-bs-dismiss="modal"
          aria-label="Fermer"
        ></button>
      </div>
      <div class="modal-body">Combien de bottes souhaitez-vous ?</div>
      <div class="modal-footer">
        <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Annuler</button>
        <button type="button" class="btn btn-success">Confirmer</button>
      </div>
    </div>
  </div>
</div>
```

Placez la fenêtre à la fin de `body`, pas dans une carte : un parent positionné peut la masquer. Bootstrap gère le clavier : Échap ferme, le focus reste dans la fenêtre.

## 4. Formulaires lisibles et accessibles · 7 min

```html
<form class="row g-3" novalidate>
  <div class="col-md-6">
    <label for="nom" class="form-label">Nom complet</label>
    <input type="text" class="form-control" id="nom" name="nom" autocomplete="name" required />
  </div>
  <div class="col-md-6">
    <label for="tel" class="form-label">Téléphone</label>
    <input
      type="tel"
      class="form-control"
      id="tel"
      name="tel"
      autocomplete="tel"
      aria-describedby="aide-tel"
      required
    />
    <div id="aide-tel" class="form-text">Exemple : 034 00 000 00</div>
  </div>
  <div class="col-12">
    <label for="ville" class="form-label">Ville</label>
    <select class="form-select" id="ville" name="ville">
      <option>Antalaha</option>
      <option>Sambava</option>
    </select>
  </div>
  <div class="col-12 d-grid d-md-block">
    <button class="btn btn-success" type="submit">Envoyer</button>
  </div>
</form>
```

- Chaque champ a un `label` relié par `for` ; un texte grisé dans le champ ne le remplace pas, il disparaît à la saisie.
- `type="tel"` ou `type="email"` affiche le bon clavier sur téléphone.
- `autocomplete` évite de retaper des informations connues.
- `d-grid d-md-block` donne un bouton pleine largeur sur téléphone, de largeur normale ensuite.

## 5. Exercices · 6 min

### Exercice 1 · Espacements

Écrivez les classes pour : une marge basse de 1,5 rem ; un remplissage vertical de 1 rem sur téléphone et de 3 rem à partir de 992 px.

### Exercice 2 · Visibilité

Un numéro de téléphone doit apparaître en bouton « Appeler » sur téléphone seulement. Un texte « Numéro du service client » doit être lu par les lecteurs d’écran sans être affiché.

### Exercice 3 · Réparer un menu

Le bouton porte `data-bs-target="menu"` et la zone `id="menu"`. Pourquoi rien ne se passe-t-il ?

## 6. Corrigés et synthèse · 3 min

### Corrigé 1

`mb-4` ; `py-3 py-lg-5`.

### Corrigé 2

```html
<a class="btn btn-success d-md-none" href="tel:+261340000000">
  <span class="visually-hidden">Numéro du service client : </span>Appeler
</a>
```

### Corrigé 3

La cible est un sélecteur CSS : il manque le dièse. Écrivez `data-bs-target="#menu"`.

### Points essentiels

- Les utilitaires remplacent le petit CSS répétitif.
- Les composants interactifs demandent le script `bundle` et des attributs `data-bs-*` exacts.
- Un libellé par champ, un texte alternatif par image, un nom par bouton sans texte.

=== @exemple | 30

## 1. Étudier l’exemple · 5 min

Reprenez l’exemple ci-dessus : ouvrez ses fichiers, puis répondez sans regarder le code. Quelles règles s’appliquent sur téléphone ? À partir de quelle largeur la mise en page change-t-elle ?

## 2. Étude de cas : la page de la coopérative · 17 min

**Contexte.** La responsable des ventes constate que les visiteurs sur téléphone quittent la page avant de voir les produits. Elle vous demande une page livrable aujourd’hui.

**Cahier des charges.**

1. Menu repliable sous 992 px avec trois liens.
2. Bandeau d’accueil : titre fluide, phrase de présentation et bouton « Voir les produits » qui mène au catalogue.
3. Quatre cartes produit : une par ligne sur téléphone, deux à partir de 576 px, quatre à partir de 1 200 px, hauteurs et boutons alignés.
4. Formulaire de contact : nom, téléphone, message.
5. Aucun défilement horizontal de 320 à 1 920 px.

**Méthode conseillée.** Dessinez d’abord le zoning sur papier (téléphone, puis ordinateur). Construisez la structure avec la grille, ajoutez les composants, puis les utilitaires. Écrivez du CSS en dernier, seulement pour ce que Bootstrap ne fournit pas.

**Liste de contrôle avant livraison.**

| Contrôle           | Comment vérifier                                           |
| ------------------ | ---------------------------------------------------------- |
| Pas de débordement | Largeur 320 px dans les outils de développement            |
| Menu utilisable    | Ouvrir et fermer au doigt, puis au clavier (Tab, Entrée)   |
| Images décrites    | Chaque `img` a un `alt` utile                              |
| Champs nommés      | Cliquer sur un libellé place le curseur dans le champ      |
| Texte lisible      | Zoom du navigateur à 200 % sans perte de contenu           |
| Poids raisonnable  | Onglet Réseau : images redimensionnées avant mise en ligne |

## 3. Corrigé commenté et synthèse · 8 min

### Corrigé de l’étude de cas

```html fichier=cooperative.html
<!doctype html>
<html lang="fr">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Vanille d’Antalaha</title>
    <link
      href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css"
      rel="stylesheet"
    />
    <style>
      h1 {
        font-size: clamp(1.75rem, 1rem + 4vw, 3.5rem);
      }
    </style>
  </head>
  <body>
    <nav class="navbar navbar-expand-lg bg-body-tertiary">
      <div class="container">
        <a class="navbar-brand" href="#">Vanille d’Antalaha</a>
        <button
          class="navbar-toggler"
          type="button"
          data-bs-toggle="collapse"
          data-bs-target="#menu"
          aria-controls="menu"
          aria-expanded="false"
          aria-label="Ouvrir le menu"
        >
          <span class="navbar-toggler-icon"></span>
        </button>
        <div class="collapse navbar-collapse" id="menu">
          <ul class="navbar-nav ms-auto">
            <li class="nav-item"><a class="nav-link" href="#produits">Produits</a></li>
            <li class="nav-item"><a class="nav-link" href="#contact">Contact</a></li>
            <li class="nav-item"><a class="nav-link" href="#contact">Commander</a></li>
          </ul>
        </div>
      </div>
    </nav>

    <header class="container py-5 text-center">
      <h1>La vanille de la région SAVA</h1>
      <p class="lead">Cultivée et préparée par les producteurs de la coopérative.</p>
      <a class="btn btn-success btn-lg" href="#produits">Voir les produits</a>
    </header>

    <main class="container">
      <section id="produits" class="row row-cols-1 row-cols-sm-2 row-cols-xl-4 g-3">
        <div class="col">
          <div class="card h-100">
            <div class="card-body d-flex flex-column">
              <h2 class="card-title h5">Gousses noires</h2>
              <p>Botte de dix.</p>
              <a class="btn btn-outline-success mt-auto" href="#contact">Demander</a>
            </div>
          </div>
        </div>
        <div class="col">
          <div class="card h-100">
            <div class="card-body d-flex flex-column">
              <h2 class="card-title h5">Poudre</h2>
              <p>Gousses entières moulues, sachet de 50 g.</p>
              <a class="btn btn-outline-success mt-auto" href="#contact">Demander</a>
            </div>
          </div>
        </div>
        <div class="col">
          <div class="card h-100">
            <div class="card-body d-flex flex-column">
              <h2 class="card-title h5">Extrait</h2>
              <p>Flacon de 100 ml.</p>
              <a class="btn btn-outline-success mt-auto" href="#contact">Demander</a>
            </div>
          </div>
        </div>
        <div class="col">
          <div class="card h-100">
            <div class="card-body d-flex flex-column">
              <h2 class="card-title h5">Coffret</h2>
              <p>Les trois produits réunis.</p>
              <a class="btn btn-outline-success mt-auto" href="#contact">Demander</a>
            </div>
          </div>
        </div>
      </section>

      <section id="contact" class="row justify-content-center py-5">
        <div class="col-lg-8">
          <h2>Nous écrire</h2>
          <form class="row g-3">
            <div class="col-md-6">
              <label class="form-label" for="nom">Nom</label>
              <input class="form-control" id="nom" name="nom" autocomplete="name" required />
            </div>
            <div class="col-md-6">
              <label class="form-label" for="tel">Téléphone</label>
              <input
                class="form-control"
                id="tel"
                name="tel"
                type="tel"
                autocomplete="tel"
                required
              />
            </div>
            <div class="col-12">
              <label class="form-label" for="message">Message</label>
              <textarea
                class="form-control"
                id="message"
                name="message"
                rows="4"
                required
              ></textarea>
            </div>
            <div class="col-12 d-grid d-md-block">
              <button class="btn btn-success">Envoyer</button>
            </div>
          </form>
        </div>
      </section>
    </main>
    <script src="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/js/bootstrap.bundle.min.js"></script>
  </body>
</html>
```

**Choix à retenir.** La grille répond au point 3 sans une ligne de CSS ; `h-100` et `mt-auto` alignent cartes et boutons ; le titre est le seul style ajouté ; les ancres `href="#produits"` suffisent pour naviguer. Le formulaire n’envoie encore rien : le traitement côté serveur est l’objet du module « Back-end et API REST ».

### Synthèse du module

1. Viewport, largeurs souples et unités relatives.
2. Mobile first : la base pour le téléphone, puis `min-width`.
3. Grille : conteneur, ligne, douze colonnes, préfixes « à partir de ».
4. Composants et utilitaires de Bootstrap, avec leurs attributs d’accessibilité.
5. Toujours vérifier à 320 px, au clavier et avec un zoom à 200 %.
