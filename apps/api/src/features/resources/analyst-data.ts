/**
 * Données fictives du classeur de la formation « Data Analyst » (débutant) : une boutique de
 * produits de Madagascar, ses ventes de janvier à septembre 2026, et les jeux d'exercices des
 * cinq modules. Tout est tiré d'un générateur à graine : le classeur est identique à chaque
 * téléchargement, et les résultats attendus se recalculent depuis les mêmes lignes.
 */

export const PERIOD = { from: Date.UTC(2026, 0, 1), to: Date.UTC(2026, 8, 30) };
const DAY = 86_400_000;

/** Générateur pseudo-aléatoire reproductible (mulberry32). */
function generator(seed: number) {
  let state = seed >>> 0;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    int: (min: number, max: number) => min + Math.floor(next() * (max - min + 1)),
    pick: <T>(items: readonly T[]) => items[Math.floor(next() * items.length)]!,
    /** Choisit selon des poids. */
    weighted: <T>(items: readonly (readonly [T, number])[]) => {
      let target = next() * items.reduce((total, [, weight]) => total + weight, 0);
      for (const [item, weight] of items) {
        target -= weight;
        if (target < 0) return item;
      }
      return items.at(-1)![0];
    },
    shuffle: <T>(items: readonly T[]) => {
      const copy = [...items];
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        [copy[i], copy[j]] = [copy[j]!, copy[i]!];
      }
      return copy;
    },
  };
}

export interface Product {
  code: string;
  nom: string;
  categorie: string;
  prix: number;
  /** Part des lignes de vente, et quantités possibles ; absent : jamais vendu. */
  sale?: { weight: number; min: number; max: number };
}

export const products: Product[] = [
  {
    code: 'P1',
    nom: 'Vanille',
    categorie: 'Épices',
    prix: 60_000,
    sale: { weight: 10, min: 1, max: 4 },
  },
  {
    code: 'P2',
    nom: 'Café',
    categorie: 'Boissons',
    prix: 12_000,
    sale: { weight: 30, min: 6, max: 30 },
  },
  {
    code: 'P3',
    nom: 'Poivre sauvage',
    categorie: 'Épices',
    prix: 35_000,
    sale: { weight: 8, min: 1, max: 4 },
  },
  {
    code: 'P4',
    nom: 'Girofle',
    categorie: 'Épices',
    prix: 18_000,
    sale: { weight: 8, min: 2, max: 10 },
  },
  {
    code: 'P5',
    nom: 'Cannelle',
    categorie: 'Épices',
    prix: 9_000,
    sale: { weight: 8, min: 3, max: 12 },
  },
  {
    code: 'P6',
    nom: 'Cacao',
    categorie: 'Boissons',
    prix: 22_000,
    sale: { weight: 7, min: 2, max: 8 },
  },
  {
    code: 'P7',
    nom: 'Litchi séché',
    categorie: 'Fruits secs',
    prix: 7_500,
    sale: { weight: 5, min: 3, max: 12 },
  },
  {
    code: 'P8',
    nom: 'Huile de coco',
    categorie: 'Épicerie',
    prix: 15_000,
    sale: { weight: 5, min: 2, max: 8 },
  },
  {
    code: 'P9',
    nom: 'Miel de forêt',
    categorie: 'Épicerie',
    prix: 25_000,
    sale: { weight: 6, min: 1, max: 6 },
  },
  {
    code: 'P10',
    nom: 'Thé vert',
    categorie: 'Boissons',
    prix: 8_000,
    sale: { weight: 5, min: 3, max: 15 },
  },
  {
    code: 'P11',
    nom: 'Sel de Mahajanga',
    categorie: 'Épicerie',
    prix: 3_000,
    sale: { weight: 3, min: 5, max: 30 },
  },
  {
    code: 'P12',
    nom: 'Sucre vanillé',
    categorie: 'Épicerie',
    prix: 14_000,
    sale: { weight: 5, min: 2, max: 10 },
  },
  // Jamais vendus : pour l'exercice « produits sans vente ».
  { code: 'P13', nom: 'Safran d’essai', categorie: 'Épices', prix: 90_000 },
  { code: 'P14', nom: 'Coffret cadeau', categorie: 'Épicerie', prix: 55_000 },
];

export const cities = [
  ['Antananarivo', 30],
  ['Toamasina', 22],
  ['Antsirabe', 15],
  ['Mahajanga', 13],
  ['Toliara', 10],
  ['Fianarantsoa', 10],
] as const;

const firstNames = [
  'Andry',
  'Haja',
  'Hery',
  'Mamy',
  'Voahangy',
  'Lalaina',
  'Fanja',
  'Tiana',
  'Njaka',
  'Miora',
  'Rado',
  'Soa',
  'Tsiory',
  'Zo',
  'Liva',
  'Naly',
];
const lastNames = [
  'Rakoto',
  'Rabe',
  'Randria',
  'Razafy',
  'Rasoa',
  'Andriam',
  'Ravelo',
  'Rakotomalala',
  'Randrianasolo',
  'Rasolofo',
];
const segments = ['Particulier', 'Restaurant', 'Boutique'] as const;

export interface Client {
  id: number;
  nom: string;
  ville: string;
  telephone: string;
  segment: string;
}

export interface Sale {
  id: number;
  date: number;
  ville: string;
  code: string;
  client_id: number;
  quantite: number;
  montant: number;
  canal: string;
}

/** Clients qui n'ont jamais acheté : pour l'exercice « clients sans achat ». */
const NEVER_BOUGHT = 14;
const CLIENTS = 160;
const SALES = 1150;
/** À partir de juillet, le café de Toamasina est en rupture : ses ventes tombent. */
const SHORTAGE_FROM = Date.UTC(2026, 6, 1);
const SHORTAGE_KEEPS = 0.4;
const monthFactor = [0.9, 0.85, 1, 1.05, 1.1, 1.1, 1.04, 1.04, 1.04];

function makeClients(): Client[] {
  const random = generator(2026);
  const clients: Client[] = [];
  const used = new Set<string>();
  for (let id = 1; id <= CLIENTS; id++) {
    let nom = '';
    do nom = `${random.pick(firstNames)} ${random.pick(lastNames)}`;
    while (used.has(nom));
    used.add(nom);
    const prefix = random.pick(['032', '033', '034', '038']);
    const blank = random.next() < 0.2;
    clients.push({
      id,
      nom,
      ville: random.weighted(cities),
      telephone: blank
        ? ''
        : `${prefix} ${random.int(10, 99)} ${random.int(100, 999)} ${random.int(10, 99)}`,
      segment: random.weighted([
        [segments[0], 60],
        [segments[1], 15],
        [segments[2], 25],
      ]),
    });
  }
  return clients;
}

function makeSales(clients: Client[]): Sale[] {
  const random = generator(9);
  const buyers = clients.slice(NEVER_BOUGHT);
  const days: number[] = [];
  for (let t = PERIOD.from; t <= PERIOD.to; t += DAY) days.push(t);
  const sellable = products.filter((p) => p.sale);
  const weightedDays = days.map((t): readonly [number, number] => {
    const date = new Date(t);
    const weekday = date.getUTCDay();
    // Moins de ventes le dimanche, plus le samedi.
    const dayFactor = weekday === 0 ? 0.35 : weekday === 6 ? 1.3 : 1;
    return [t, dayFactor * monthFactor[date.getUTCMonth()]!];
  });
  const lines: Omit<Sale, 'id'>[] = [];
  while (lines.length < SALES) {
    const date = random.weighted(weightedDays);
    const ville = random.weighted(cities);
    const product = random.weighted(sellable.map((p) => [p, p.sale!.weight] as const));
    const quantite = random.int(product.sale!.min, product.sale!.max);
    const draw = random.next();
    const client = random.pick(buyers.filter((c) => c.ville === ville));
    // Les tirages sont faits avant le filtre : la rupture ne décale pas les autres ventes.
    if (ville === 'Toamasina' && product.code === 'P2' && date >= SHORTAGE_FROM) {
      if (draw > SHORTAGE_KEEPS) continue;
    }
    lines.push({
      date,
      ville,
      code: product.code,
      client_id: client.id,
      quantite,
      montant: product.prix * quantite,
      canal: 'Caisse',
    });
  }
  lines.sort((a, b) => a.date - b.date);
  return lines.map((line, index) => ({ id: index + 1, ...line }));
}

export const clients = makeClients();
export const sales = makeSales(clients);

// ---------- calendrier ----------
const dayNames = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
export const monthNames = [
  'janvier',
  'février',
  'mars',
  'avril',
  'mai',
  'juin',
  'juillet',
  'août',
  'septembre',
  'octobre',
  'novembre',
  'décembre',
];

export interface CalendarDay {
  date: number;
  annee: number;
  trimestre: string;
  mois: number;
  nom_mois: string;
  jour: string;
  ouvre: string;
}

export const calendar: CalendarDay[] = [];
for (let t = PERIOD.from; t <= PERIOD.to; t += DAY) {
  const date = new Date(t);
  const weekday = date.getUTCDay();
  calendar.push({
    date: t,
    annee: date.getUTCFullYear(),
    trimestre: `T${Math.floor(date.getUTCMonth() / 3) + 1}`,
    mois: date.getUTCMonth() + 1,
    nom_mois: monthNames[date.getUTCMonth()]!,
    jour: dayNames[weekday]!,
    ouvre: weekday === 0 ? 'non' : 'oui',
  });
}

// ---------- exercices ----------
export interface Mess {
  ligne: number;
  date: number | string;
  ville: string;
  code: string;
  client: string;
  montant: number | string | null;
}

/** Ce que chaque défaut a touché : de quoi vérifier un nettoyage. */
export const defects = {
  villes: { label: 'Antananarivo écrit « Tana », « tana », « TANA » ou avec un espace', rows: 16 },
  codes: { label: 'Code produit avec espace ou en minuscules', rows: 8 },
  datesTexte: { label: 'Date écrite en texte (deux formats)', rows: 16 },
  montantsTexte: { label: 'Montant en texte, avec un espace (« 120 000 »)', rows: 8 },
  negatifs: { label: 'Montant négatif (à rejeter)', rows: 5 },
  vides: { label: 'Montant absent (à rejeter)', rows: 4 },
  accents: { label: 'Accents cassés dans le nom du client', rows: 6 },
  doublons: { label: 'Ligne en double (copie exacte)', rows: 12 },
} as const;

/** Un nom dont l'encodage a été mal lu, comme dans un CSV ouvert avec la mauvaise option. */
const mojibake = (text: string) => Buffer.from(text, 'utf8').toString('latin1');

function makeMess() {
  const random = generator(77);
  const base = sales.filter((_, i) => i % 11 === 0).slice(0, 100);
  const rows: Mess[] = base.map((sale, index) => {
    const client = clients.find((c) => c.id === sale.client_id)!;
    return {
      ligne: index + 1,
      date: sale.date,
      ville: sale.ville,
      code: sale.code,
      client: client.nom,
      montant: sale.montant,
    };
  });
  // Les défauts frappent des lignes différentes : leur nombre est exact.
  const order = random.shuffle(rows.map((_, i) => i));
  const take = (count: number) => order.splice(0, count);
  for (const [n, i] of take(defects.villes.rows).entries()) {
    rows[i]!.ville = ['Tana', 'Tana', 'tana', 'TANA', 'Antananarivo '][n % 5]!;
  }
  for (const i of take(defects.codes.rows)) {
    rows[i]!.code = random.next() < 0.5 ? ` ${rows[i]!.code}` : rows[i]!.code.toLowerCase();
  }
  for (const [n, i] of take(defects.datesTexte.rows).entries()) {
    const date = new Date(rows[i]!.date as number);
    const [d, m, y] = [date.getUTCDate(), date.getUTCMonth() + 1, date.getUTCFullYear()];
    const pad = (value: number) => String(value).padStart(2, '0');
    rows[i]!.date = n % 2 ? `${pad(d)}/${pad(m)}/${y}` : `${y}-${pad(m)}-${pad(d)}`;
  }
  for (const i of take(defects.montantsTexte.rows)) {
    rows[i]!.montant = String(rows[i]!.montant).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  }
  for (const i of take(defects.negatifs.rows)) rows[i]!.montant = -(rows[i]!.montant as number);
  for (const i of take(defects.vides.rows)) rows[i]!.montant = null;
  for (const i of take(defects.accents.rows)) {
    rows[i]!.client = mojibake(`Hérilalaina ${random.pick(lastNames)}`);
  }
  // Les copies partent de lignes saines.
  const clean = order.slice(0, defects.doublons.rows);
  for (const i of clean) rows.push({ ...rows[i]!, ligne: rows.length + 1 });
  return rows;
}

export const mess = makeMess();

/** Exercice 1.1 : montants et taux de remise. */
export const discounts = (() => {
  const random = generator(11);
  return {
    rate: 0.1,
    rows: Array.from({ length: 30 }, (_, i) => ({
      commande: `CMD-${String(i + 1).padStart(3, '0')}`,
      montant: random.int(40, 360) * 500,
    })),
  };
})();

/** Exercice 1.2 : commandes par ville, dont « Tana ». */
export const orders = (() => {
  const random = generator(12);
  return Array.from({ length: 40 }, (_, i) => ({
    commande: `CMD-${String(i + 1).padStart(3, '0')}`,
    ville: random.weighted([
      ['Tana', 40],
      ['Toamasina', 25],
      ['Antsirabe', 20],
      ['Toliara', 15],
    ] as const),
    montant: random.int(10, 240) * 1000,
  }));
})();

/** Exercice 1.3 : une table de prix non triée et des codes à retrouver. */
export const lookup = (() => {
  const table = [
    ['P7', 'Litchi séché', 7_500],
    ['P2', 'Café', 12_000],
    ['P11', 'Sel de Mahajanga', 3_000],
    ['P1', 'Vanille', 60_000],
    ['P9', 'Miel de forêt', 25_000],
    ['P4', 'Girofle', 18_000],
    ['P12', 'Sucre vanillé', 14_000],
    ['P5', 'Cannelle', 9_000],
  ] as const;
  const wanted = ['P1', 'P2', 'P4', 'P5', 'P7', 'P9', 'P11', 'P12'];
  return {
    table,
    wanted: wanted.map((code) => ({
      code,
      prix: table.find(([c]) => c === code)![2],
    })),
  };
})();

// ---------- chiffres de référence ----------
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
const inMonth = (sale: Sale, month: number) => new Date(sale.date).getUTCMonth() === month;
const quarter = (sale: Sale) => Math.floor(new Date(sale.date).getUTCMonth() / 3) + 1;

export const totals = {
  revenue: sum(sales.map((s) => s.montant)),
  byCity: new Map<string, number>(
    cities.map(([city]) => [
      city,
      sum(sales.filter((s) => s.ville === city).map((s) => s.montant)),
    ]),
  ),
  byQuarter: (q: number, city?: string) =>
    sum(sales.filter((s) => quarter(s) === q && (!city || s.ville === city)).map((s) => s.montant)),
  byMonth: (month: number, city?: string, code?: string) =>
    sum(
      sales
        .filter(
          (s) => inMonth(s, month) && (!city || s.ville === city) && (!code || s.code === code),
        )
        .map((s) => s.montant),
    ),
  distinctClients: new Set(sales.map((s) => s.client_id)).size,
};
