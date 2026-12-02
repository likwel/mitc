/**
 * Classeur Excel de la formation « Data Analyst » (débutant). Une feuille de données par notion
 * du cours, une feuille par exercice d'Excel, et les résultats attendus des cinq modules : de
 * quoi vérifier un travail sans attendre la correction.
 *
 * Les formules sont écrites dans la langue du fichier (anglais, séparateur virgule) : Excel les
 * affiche dans celle de la personne. Les résultats sont aussi enregistrés, pour les logiciels
 * qui ne recalculent pas.
 */
import ExcelJS from 'exceljs';
import {
  calendar,
  cities,
  clients,
  defects,
  discounts,
  lookup,
  mess,
  monthNames,
  orders,
  products,
  sales,
  totals,
} from './analyst-data.js';

const BRAND = 'FF454E9D';
const SOFT = 'FFEAE8F8';
const MONEY = '#,##0';
const DATE = 'dd/mm/yyyy';

const date = (t: number) => new Date(t);
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

type Sheet = ExcelJS.Worksheet;

/** Un tableau Excel nommé : filtres, bandes, et références structurées (ventes[montant]). */
function table(
  sheet: Sheet,
  name: string,
  columns: { name: string; width: number; format?: string }[],
  rows: (string | number | Date | null)[][],
) {
  sheet.addTable({
    name,
    ref: 'A1',
    headerRow: true,
    totalsRow: false,
    style: { theme: 'TableStyleMedium2', showRowStripes: true },
    columns: columns.map(({ name: header }) => ({ name: header, filterButton: true })),
    rows,
  });
  columns.forEach(({ width, format }, i) => {
    const column = sheet.getColumn(i + 1);
    column.width = width;
    if (format) column.numFmt = format;
  });
  // Le titre du tableau garde son format : seule la zone de données prend celui de la colonne.
  sheet.views = [{ state: 'frozen', ySplit: 1 }];
}

const title = (sheet: Sheet, text: string, subtitle?: string) => {
  sheet.getCell('A1').value = text;
  sheet.getCell('A1').font = { size: 18, bold: true, color: { argb: BRAND } };
  if (subtitle) {
    sheet.getCell('A2').value = subtitle;
    sheet.getCell('A2').font = { italic: true, color: { argb: 'FF5B5E7A' } };
  }
};

/** Une bande de titre sur toute la largeur utile : le texte ne se replie pas dans une colonne étroite. */
const band = (sheet: Sheet, line: number, text: string, columns: number) => {
  sheet.getRow(line).getCell(1).value = text;
  sheet.mergeCells(line, 1, line, columns);
  heading(sheet.getRow(line), columns);
  sheet.getRow(line).getCell(1).alignment = { vertical: 'middle', wrapText: false };
};

/** À l'impression, une page de large : rien n'est coupé sur le côté. */
const printable = (sheet: Sheet) => {
  sheet.pageSetup = { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 };
};

const heading = (row: ExcelJS.Row, columns = 4) => {
  for (let c = 1; c <= columns; c++) {
    const cell = row.getCell(c);
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: BRAND } };
    cell.alignment = { vertical: 'middle', wrapText: true };
  }
};

// ---------- feuilles de données ----------
function dataSheets(book: ExcelJS.Workbook) {
  const ventes = book.addWorksheet('ventes', { properties: { tabColor: { argb: BRAND } } });
  table(
    ventes,
    'ventes',
    [
      { name: 'id', width: 8 },
      { name: 'date', width: 13, format: DATE },
      { name: 'ville', width: 16 },
      { name: 'code', width: 8 },
      { name: 'client_id', width: 11 },
      { name: 'quantite', width: 10 },
      { name: 'montant', width: 13, format: MONEY },
      { name: 'canal', width: 9 },
    ],
    sales.map((s) => [
      s.id,
      date(s.date),
      s.ville,
      s.code,
      s.client_id,
      s.quantite,
      s.montant,
      s.canal,
    ]),
  );

  const produits = book.addWorksheet('produits', { properties: { tabColor: { argb: BRAND } } });
  table(
    produits,
    'produits',
    [
      { name: 'code', width: 8 },
      { name: 'nom', width: 22 },
      { name: 'categorie', width: 14 },
      { name: 'prix', width: 12, format: MONEY },
    ],
    products.map((p) => [p.code, p.nom, p.categorie, p.prix]),
  );

  const clientSheet = book.addWorksheet('clients', { properties: { tabColor: { argb: BRAND } } });
  table(
    clientSheet,
    'clients',
    [
      { name: 'id', width: 8 },
      { name: 'nom', width: 24 },
      { name: 'ville', width: 16 },
      { name: 'telephone', width: 16 },
      { name: 'segment', width: 13 },
    ],
    // Un téléphone absent est une vraie cellule vide : COALESCE, NB.VIDE… ont de quoi travailler.
    clients.map((c) => [c.id, c.nom, c.ville, c.telephone || null, c.segment]),
  );

  const calendrier = book.addWorksheet('calendrier', { properties: { tabColor: { argb: BRAND } } });
  table(
    calendrier,
    'calendrier',
    [
      { name: 'date', width: 13, format: DATE },
      { name: 'annee', width: 8 },
      { name: 'trimestre', width: 10 },
      { name: 'mois', width: 7 },
      { name: 'nom_mois', width: 12 },
      { name: 'jour', width: 11 },
      { name: 'ouvre', width: 8 },
    ],
    calendar.map((d) => [date(d.date), d.annee, d.trimestre, d.mois, d.nom_mois, d.jour, d.ouvre]),
  );

  const brutes = book.addWorksheet('ventes_brutes', {
    properties: { tabColor: { argb: 'FFDC2626' } },
  });
  table(
    brutes,
    'ventes_brutes',
    [
      { name: 'ligne', width: 8 },
      { name: 'date', width: 14 },
      { name: 'ville', width: 16 },
      { name: 'code', width: 8 },
      { name: 'client', width: 26 },
      { name: 'montant', width: 13 },
    ],
    mess.map((m) => [
      m.ligne,
      // Les dates écrites en texte restent du texte, comme dans un fichier mal préparé.
      typeof m.date === 'number' ? date(m.date) : m.date,
      m.ville,
      m.code,
      m.client,
      m.montant,
    ]),
  );
  // Seules les vraies dates reçoivent un format de date ; le texte n'en a pas.
  brutes.getColumn(2).eachCell((cell, row) => {
    if (row > 1 && cell.value instanceof Date) cell.numFmt = DATE;
  });
  brutes.getColumn(6).eachCell((cell, row) => {
    if (row > 1 && typeof cell.value === 'number') cell.numFmt = MONEY;
  });
}

// ---------- exercices d'Excel ----------
function exerciseSheets(book: ExcelJS.Workbook) {
  const orange = { tabColor: { argb: 'FFEA580C' } };

  const first = book.addWorksheet('Ex 1.1', { properties: orange });
  first.addRow(['commande', 'montant', 'montant remisé', null, 'Taux de remise']);
  heading(first.getRow(1), 3);
  first.getCell('E1').font = { bold: true };
  first.getCell('F1').value = discounts.rate;
  first.getCell('F1').numFmt = '0%';
  first.getCell('F1').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: SOFT } };
  discounts.rows.forEach((row, i) => {
    first.addRow([row.commande, row.montant]);
    first.getCell(`B${i + 2}`).numFmt = MONEY;
    first.getCell(`C${i + 2}`).numFmt = MONEY;
  });
  first.getCell('H1').value =
    'Exercice 1.1 : écrivez en C2 la formule du montant remisé, à recopier vers le bas. ' +
    'Le taux est en F1.';
  first.getCell('H1').alignment = { wrapText: true, vertical: 'top' };
  first.mergeCells('H1:L5');
  [12, 12, 16, 3, 16, 9, 3, 12].forEach((width, i) => (first.getColumn(i + 1).width = width));
  first.views = [{ state: 'frozen', ySplit: 1 }];

  const second = book.addWorksheet('Ex 1.2', { properties: orange });
  second.addRow(['commande', 'ville', 'montant']);
  heading(second.getRow(1), 3);
  orders.forEach((order, i) => {
    second.addRow([order.commande, order.ville, order.montant]);
    second.getCell(`C${i + 2}`).numFmt = MONEY;
  });
  second.getCell('E1').value =
    'Exercice 1.2 : comptez les commandes de la ville « Tana » d’au moins 50 000. ' +
    'Les villes sont en colonne B, les montants en colonne C.';
  second.getCell('E1').alignment = { wrapText: true, vertical: 'top' };
  second.mergeCells('E1:J5');
  [12, 14, 12, 3].forEach((width, i) => (second.getColumn(i + 1).width = width));
  second.views = [{ state: 'frozen', ySplit: 1 }];

  const third = book.addWorksheet('Ex 1.3', { properties: orange });
  third.addRow(['code', 'nom', 'prix', null, 'code commandé', 'prix trouvé']);
  heading(third.getRow(1), 3);
  third.getCell('E1').font = { bold: true, color: { argb: 'FFFFFFFF' } };
  third.getCell('F1').font = { bold: true, color: { argb: 'FFFFFFFF' } };
  for (const cell of ['E1', 'F1']) {
    third.getCell(cell).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: BRAND } };
  }
  lookup.table.forEach(([code, name, price], i) => {
    third.getRow(i + 2).getCell(1).value = code;
    third.getRow(i + 2).getCell(2).value = name;
    third.getRow(i + 2).getCell(3).value = price;
    third.getRow(i + 2).getCell(3).numFmt = MONEY;
  });
  lookup.wanted.forEach(({ code }, i) => (third.getRow(i + 2).getCell(5).value = code));
  third.getCell('H1').value =
    'Exercice 1.3 : retrouvez dans « prix trouvé » le prix de chaque code commandé avec ' +
    'RECHERCHEV, d’abord sans le dernier argument, puis en le complétant. La table de prix ' +
    'n’est pas triée.';
  third.getCell('H1').alignment = { wrapText: true, vertical: 'top' };
  third.mergeCells('H1:M6');
  [8, 20, 11, 3, 16, 14].forEach((width, i) => (third.getColumn(i + 1).width = width));
  third.views = [{ state: 'frozen', ySplit: 1 }];
}

// ---------- résultats attendus ----------
type Result = number | string | { formula: string; result: number | string };

function results(book: ExcelJS.Workbook) {
  const sheet = book.addWorksheet('Résultats attendus', {
    properties: { tabColor: { argb: 'FF15803D' } },
  });
  [10, 52, 62, 24].forEach((width, i) => (sheet.getColumn(i + 1).width = width));
  title(
    sheet,
    'Résultats attendus',
    'Comparez votre résultat à celui-ci. La colonne « Méthode » donne la formule, la requête ou la mesure.',
  );

  let line = 4;
  const section = (text: string) => {
    band(sheet, line, text, 12);
    line += 1;
  };
  const columns = () => {
    sheet.getRow(line).values = ['Repère', 'Question', 'Méthode', 'Résultat attendu'];
    sheet.getRow(line).font = { bold: true };
    for (let c = 1; c <= 4; c++) {
      sheet.getRow(line).getCell(c).fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: SOFT },
      };
    }
    line += 1;
  };
  const add = (ref: string, question: string, method: string, result: Result, format?: string) => {
    const row = sheet.getRow(line);
    row.values = [ref, question, method, result as ExcelJS.CellValue];
    for (const c of [2, 3]) row.getCell(c).alignment = { wrapText: true, vertical: 'top' };
    row.getCell(1).alignment = { vertical: 'top' };
    const cell = row.getCell(4);
    cell.alignment = { horizontal: 'right', vertical: 'top', wrapText: true };
    cell.font = { bold: true };
    if (format) cell.numFmt = format;
    line += 1;
  };
  const gap = () => (line += 1);

  const total = totals.revenue;
  const city = (name: string) => totals.byCity.get(name)!;
  const ranking = [...totals.byCity.entries()].sort((a, b) => b[1] - a[1]);
  const q = (n: number, name?: string) => totals.byQuarter(n, name);
  const quarterFormula = (n: number, name?: string) =>
    `SUMIFS(ventes[montant],ventes[date],">="&DATE(2026,${3 * n - 2},1),ventes[date],"<"&EDATE(DATE(2026,${3 * n - 2},1),3)${name ? `,ventes[ville],"${name}"` : ''})`;
  const cafe = sum(sales.filter((s) => s.code === 'P2').map((s) => s.montant));
  const names = new Intl.NumberFormat('fr-FR');

  // Module 1
  section('Module 1 · Excel pour l’analyse');
  columns();
  add(
    'Ex 1.1',
    'Total des montants remisés (colonne C remplie)',
    'C2 : =B2*(1-$F$1), recopiée jusqu’à la ligne 31, puis =SOMME(C2:C31)',
    {
      formula: "SUMPRODUCT('Ex 1.1'!B2:B31*(1-'Ex 1.1'!F1))",
      result: sum(discounts.rows.map((r) => r.montant)) * (1 - discounts.rate),
    },
    MONEY,
  );
  add('Ex 1.2', 'Commandes de Tana d’au moins 50 000', '=NB.SI.ENS(B:B;"Tana";C:C;">=50000")', {
    formula: `COUNTIFS('Ex 1.2'!B:B,"Tana",'Ex 1.2'!C:C,">=50000")`,
    result: orders.filter((o) => o.ville === 'Tana' && o.montant >= 50_000).length,
  });
  add(
    'Ex 1.3',
    'Somme des huit prix exacts retrouvés',
    '=RECHERCHEV(E2;A:C;3;FAUX) recopiée vers le bas, puis =SOMME(F2:F9). Sans FAUX, la recherche est approchée : le total est faux, ou #N/A apparaît',
    {
      formula: "SUMPRODUCT(SUMIF('Ex 1.3'!A2:A9,'Ex 1.3'!E2:E9,'Ex 1.3'!C2:C9))",
      result: sum(lookup.wanted.map((w) => w.prix)),
    },
    MONEY,
  );
  add('M1-4', 'Lignes de vente (feuille ventes)', '=NBVAL(ventes[id])', {
    formula: 'COUNTA(ventes[id])',
    result: sales.length,
  });
  add(
    'M1-5',
    'Chiffre d’affaires total',
    '=SOMME(ventes[montant])',
    { formula: 'SUM(ventes[montant])', result: total },
    MONEY,
  );
  add(
    'M1-6',
    'Chiffre d’affaires de Toamasina',
    '=SOMME.SI.ENS(ventes[montant];ventes[ville];"Toamasina")',
    { formula: 'SUMIFS(ventes[montant],ventes[ville],"Toamasina")', result: city('Toamasina') },
    MONEY,
  );
  add(
    'M1-7',
    'Prix du produit de la première vente (RECHERCHEX ou INDEX/EQUIV)',
    '=INDEX(produits[prix];EQUIV(INDEX(ventes[code];1);produits[code];0))',
    {
      formula: 'INDEX(produits[prix],MATCH(INDEX(ventes[code],1),produits[code],0))',
      result: products.find((p) => p.code === sales[0]!.code)!.prix,
    },
    MONEY,
  );
  gap();
  sheet.getRow(line).values = [
    'Tableau croisé dynamique attendu : lignes Ville, colonnes Mois, valeurs Somme de montant',
  ];
  sheet.getRow(line).font = { bold: true };
  line += 1;
  const grid = line;
  sheet.getRow(grid).values = [
    '',
    'Ville',
    ...monthNames.slice(0, 9).map((m) => m.slice(0, 4) + '.'),
    'Total',
  ];
  sheet.getRow(grid).font = { bold: true };
  for (let c = 1; c <= 12; c++) {
    sheet.getRow(grid).getCell(c).fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: SOFT },
    };
  }
  cities.forEach(([name], r) => {
    const row = sheet.getRow(grid + 1 + r);
    row.getCell(2).value = name;
    for (let m = 0; m < 9; m++) {
      const cell = row.getCell(3 + m);
      cell.value = {
        formula: `SUMIFS(ventes[montant],ventes[ville],$B${grid + 1 + r},ventes[date],">="&DATE(2026,${m + 1},1),ventes[date],"<"&EDATE(DATE(2026,${m + 1},1),1))`,
        result: totals.byMonth(m, name),
      };
      cell.numFmt = MONEY;
    }
    const last = row.getCell(12);
    last.value = { formula: `SUM(C${grid + 1 + r}:K${grid + 1 + r})`, result: city(name) };
    last.numFmt = MONEY;
    last.font = { bold: true };
  });
  const footer = sheet.getRow(grid + 1 + cities.length);
  footer.getCell(2).value = 'Total';
  footer.font = { bold: true };
  for (let m = 0; m < 10; m++) {
    const letter = String.fromCharCode('C'.charCodeAt(0) + m);
    const cell = footer.getCell(3 + m);
    cell.value = {
      formula: `SUM(${letter}${grid + 1}:${letter}${grid + cities.length})`,
      result: m < 9 ? totals.byMonth(m) : total,
    };
    cell.numFmt = MONEY;
  }
  [5, 6, 7, 8, 9, 10, 11, 12].forEach((c) => (sheet.getColumn(c).width = 14));
  line = grid + cities.length + 3;

  // Module 2
  section(
    'Module 2 · SQL pour l’analyse (chargez les feuilles ventes, produits et clients en tables)',
  );
  columns();
  add(
    'M2-1',
    'Les trois villes au plus gros chiffre d’affaires',
    'SELECT ville, SUM(montant) AS total FROM ventes GROUP BY ville ORDER BY total DESC LIMIT 3;',
    ranking
      .slice(0, 3)
      .map(([name, value]) => `${name} : ${names.format(value)}`)
      .join('\n'),
  );
  add(
    'M2-2',
    'Les villes dont le total dépasse 20 000 000',
    'SELECT ville, SUM(montant) FROM ventes GROUP BY ville HAVING SUM(montant) > 20000000;  (HAVING, pas WHERE)',
    ranking
      .filter(([, value]) => value > 20_000_000)
      .map(([name]) => name)
      .join(', '),
  );
  add(
    'M2-3',
    'Les produits jamais vendus',
    'SELECT p.nom FROM produits p LEFT JOIN ventes v ON v.code = p.code WHERE v.id IS NULL;',
    products
      .filter((p) => !p.sale)
      .map((p) => p.nom)
      .join(', '),
  );
  add(
    'M2-4',
    'Les clients sans aucun achat',
    'SELECT COUNT(*) FROM clients c LEFT JOIN ventes v ON v.client_id = c.id WHERE v.id IS NULL;',
    clients.filter((c) => !sales.some((s) => s.client_id === c.id)).length,
  );
  add(
    'M2-5',
    'Clients sans numéro de téléphone',
    'SELECT COUNT(*) - COUNT(telephone) FROM clients;',
    clients.filter((c) => !c.telephone).length,
  );
  const categories = [...new Set(products.map((p) => p.categorie))];
  add(
    'M2-6',
    'Chiffre d’affaires par catégorie de produit',
    'SELECT p.categorie, SUM(v.montant) FROM ventes v JOIN produits p ON p.code = v.code GROUP BY p.categorie ORDER BY 2 DESC;',
    categories
      .map(
        (category) =>
          [
            category,
            sum(
              sales
                .filter((s) => products.find((p) => p.code === s.code)!.categorie === category)
                .map((s) => s.montant),
            ),
          ] as const,
      )
      .sort((a, b) => b[1] - a[1])
      .map(([name, value]) => `${name} : ${names.format(value)}`)
      .join('\n'),
  );
  gap();

  // Module 3
  section('Module 3 · Power BI (importez les quatre tables de données ; reliez ventes aux autres)');
  columns();
  add(
    'M3-1',
    'Nombre de clients différents ayant acheté',
    'Clients = DISTINCTCOUNT(ventes[client_id])',
    {
      formula: 'SUMPRODUCT(1/COUNTIF(ventes[client_id],ventes[client_id]))',
      result: totals.distinctClients,
    },
  );
  add(
    'M3-2',
    'Part des ventes d’Antananarivo dans le total',
    'Part Tana = DIVIDE(CALCULATE([Chiffre]; ventes[ville] = "Antananarivo"); [Chiffre])',
    {
      formula: 'SUMIFS(ventes[montant],ventes[ville],"Antananarivo")/SUM(ventes[montant])',
      result: city('Antananarivo') / total,
    },
    '0.0%',
  );
  add(
    'M3-3',
    'Panier moyen (chiffre d’affaires par ligne de vente)',
    'Panier moyen = DIVIDE([Chiffre]; COUNTROWS(ventes))',
    { formula: 'SUM(ventes[montant])/COUNTA(ventes[id])', result: total / sales.length },
    MONEY,
  );
  add(
    'M3-4',
    'Jours de la table calendrier (une ligne par jour, sans trou)',
    'Calendrier : une ligne par date du 1er janvier au 30 septembre, reliée à ventes[date]',
    { formula: 'COUNTA(calendrier[date])', result: calendar.length },
  );
  for (let m = 0; m < 9; m++) {
    add(
      `M3-${5 + m}`,
      `Chiffre d’affaires de ${monthNames[m]}`,
      m === 0 ? 'Visuel : mois (table calendrier) en axe, [Chiffre] en valeur' : '',
      {
        formula: `SUMIFS(ventes[montant],ventes[date],">="&DATE(2026,${m + 1},1),ventes[date],"<"&EDATE(DATE(2026,${m + 1},1),1))`,
        result: totals.byMonth(m),
      },
      MONEY,
    );
  }
  gap();

  // Module 4
  section(
    'Module 4 · Talend (le fichier d’entrée est la feuille ventes_brutes, exportée en CSV UTF-8)',
  );
  columns();
  add('M4-1', 'Lignes lues', 'tFileInputDelimited', {
    formula: 'COUNTA(ventes_brutes[ligne])',
    result: mess.length,
  });
  add(
    'M4-2',
    'Montants négatifs à rejeter',
    'tFilterRow : montant > 0 ; le rejet va dans rejets.csv avec son motif',
    { formula: 'COUNTIF(ventes_brutes[montant],"<0")', result: defects.negatifs.rows },
  );
  add('M4-3', 'Montants absents à rejeter', 'tFilterRow : montant non nul', {
    formula: 'COUNTBLANK(ventes_brutes[montant])',
    result: defects.vides.rows,
  });
  add(
    'M4-4',
    'Montants écrits en texte, à convertir',
    'tReplace (espace supprimé) puis conversion en entier',
    { formula: 'SUMPRODUCT(--ISTEXT(ventes_brutes[montant]))', result: defects.montantsTexte.rows },
  );
  add(
    'M4-5',
    'Doublons exacts à supprimer',
    'tUniqRow sur toutes les colonnes',
    defects.doublons.rows,
  );
  add(
    'M4-6',
    'Lignes à garder une fois les rejets et les doublons retirés',
    'En sortie du job : lues − rejetées − doublons',
    mess.length - defects.negatifs.rows - defects.vides.rows - defects.doublons.rows,
  );
  add(
    'M4-7',
    'Lignes dont les accents sont cassés (vérifier l’encodage)',
    'Encodage du composant de lecture : UTF-8, identique à celui du fichier',
    defects.accents.rows,
  );
  gap();
  sheet.getRow(line).values = [
    '',
    'Défauts cachés dans ventes_brutes',
    'Où chercher',
    'Lignes concernées',
  ];
  sheet.getRow(line).font = { bold: true };
  line += 1;
  for (const [n, defect] of Object.values(defects).entries()) {
    sheet.getRow(line).values = [`D${n + 1}`, defect.label, '', defect.rows];
    sheet.getRow(line).getCell(2).alignment = { wrapText: true };
    sheet.getRow(line).getCell(4).alignment = { horizontal: 'right' };
    line += 1;
  }
  gap();

  // Module 5
  const drop = q(3) - q(2);
  section('Module 5 · Mini-projet et data storytelling');
  columns();
  add(
    'M5-1',
    'Chiffre d’affaires du 1er trimestre',
    'Somme des ventes de janvier à mars',
    { formula: quarterFormula(1), result: q(1) },
    MONEY,
  );
  add(
    'M5-2',
    'Chiffre d’affaires du 2e trimestre',
    'Somme des ventes d’avril à juin',
    { formula: quarterFormula(2), result: q(2) },
    MONEY,
  );
  add(
    'M5-3',
    'Chiffre d’affaires du 3e trimestre',
    'Somme des ventes de juillet à septembre',
    { formula: quarterFormula(3), result: q(3) },
    MONEY,
  );
  add(
    'M5-4',
    'Évolution du 3e trimestre par rapport au 2e',
    '(T3 − T2) / T2',
    {
      formula: `(${quarterFormula(3)}-${quarterFormula(2)})/${quarterFormula(2)}`,
      result: drop / q(2),
    },
    '0.0%',
  );
  add(
    'M5-5',
    'Évolution de Toamasina entre ces deux trimestres',
    'Même calcul, filtré sur la ville',
    {
      formula: `${quarterFormula(3, 'Toamasina')}-${quarterFormula(2, 'Toamasina')}`,
      result: q(3, 'Toamasina') - q(2, 'Toamasina'),
    },
    MONEY,
  );
  add(
    'M5-6',
    'Part de Toamasina dans la baisse totale',
    'Écart de Toamasina / écart total',
    {
      formula: `(${quarterFormula(3, 'Toamasina')}-${quarterFormula(2, 'Toamasina')})/(${quarterFormula(3)}-${quarterFormula(2)})`,
      result: (q(3, 'Toamasina') - q(2, 'Toamasina')) / drop,
    },
    '0%',
  );
  add(
    'M5-7',
    'Part du café dans le chiffre d’affaires',
    'Le produit P2 sur le total',
    {
      formula: 'SUMIFS(ventes[montant],ventes[code],"P2")/SUM(ventes[montant])',
      result: cafe / total,
    },
    '0%',
  );
  add(
    'M5-8',
    'Café vendu à Toamasina : juin puis juillet',
    'Filtre ville et produit, par mois',
    `${names.format(totals.byMonth(5, 'Toamasina', 'P2'))} puis ${names.format(totals.byMonth(6, 'Toamasina', 'P2'))}`,
  );
  add(
    'M5-9',
    'Message à retenir',
    'Titre porteur pour le visuel principal',
    `Toamasina explique ${Math.round(((q(3, 'Toamasina') - q(2, 'Toamasina')) / drop) * 100)} % de la baisse du 3e trimestre`,
  );
  sheet.views = [{ state: 'frozen', ySplit: 3 }];
  printable(sheet);
}

// ---------- mini-projet ----------
function projectSheet(book: ExcelJS.Workbook) {
  const sheet = book.addWorksheet('Projet', { properties: { tabColor: { argb: 'FF7C3AED' } } });
  [6, 46, 60].forEach((width, i) => (sheet.getColumn(i + 1).width = width));
  title(
    sheet,
    'Mini-projet : les ventes baissent-elles, et pourquoi ?',
    'Module 5 · Mini-projet et data storytelling',
  );
  const block = (from: number, name: string, head: string[], rows: string[][]) => {
    band(sheet, from, name, 3);
    sheet.getRow(from + 1).values = ['', ...head];
    sheet.getRow(from + 1).font = { bold: true };
    rows.forEach((row, i) => {
      const cells = sheet.getRow(from + 2 + i);
      cells.values = ['', ...row];
      for (const c of [2, 3]) cells.getCell(c).alignment = { wrapText: true, vertical: 'top' };
    });
    return from + rows.length + 3;
  };
  let at = 4;
  at = block(
    at,
    '1 · La demande',
    ['Formulation', 'À faire'],
    [
      [
        '« Comment vont les ventes ? »',
        'Reformulez en question mesurable : quelle mesure, quelle période, quelle décision ?',
      ],
      ['Votre question', ''],
    ],
  );
  at = block(
    at,
    '2 · Les données et leurs limites',
    ['Élément', 'À noter'],
    [
      ['Source', 'Caisse des points de vente (feuille ventes)'],
      ['Période couverte', '1er janvier au 30 septembre 2026'],
      ['Ce qui manque', 'Les ventes en ligne ne sont pas incluses'],
      [
        'Sens des colonnes',
        'À compléter : id, date, ville, code, client_id, quantité, montant, canal',
      ],
      ['Autres limites', ''],
    ],
  );
  at = block(
    at,
    '3 · L’analyse',
    ['Étape', 'Ce que vous faites'],
    [
      ['Comparer', 'Chaque trimestre au précédent, puis chaque ville'],
      ['Découper', 'Localiser l’écart : ville, produit, mois'],
      [
        'Expliquer',
        'La cause la plus probable, et ce que les données ne permettent pas d’affirmer',
      ],
    ],
  );
  at = block(
    at,
    '4 · La restitution',
    ['Partie', 'Votre texte'],
    [
      ['Contexte', ''],
      ['Constat', ''],
      ['Cause probable', ''],
      ['Recommandation', ''],
    ],
  );
  at = block(
    at,
    '5 · Liste de contrôle',
    ['Point', 'Fait ?'],
    [
      ['Un titre qui annonce la conclusion', ''],
      ['Un seul message par visuel', ''],
      ['Axe des barres à partir de zéro, unités indiquées', ''],
      ['Période et source écrites sous le visuel', ''],
      ['Une phrase de conclusion préparée pour la fin', ''],
    ],
  );
  void at;
  printable(sheet);
}

// ---------- page d'accueil ----------
function readme(book: ExcelJS.Workbook) {
  const sheet = book.addWorksheet('Lisez-moi', { properties: { tabColor: { argb: 'FF111827' } } });
  [24, 20, 70, 12].forEach((width, i) => (sheet.getColumn(i + 1).width = width));
  title(sheet, 'Classeur de la formation Data Analyst : Excel, SQL, Power BI et Talend');
  sheet.getCell('A3').value =
    'Les données sont fictives : une boutique de produits de Madagascar et ses ventes de janvier à ' +
    'septembre 2026. Elles servent aux exercices des cinq modules. Gardez ce fichier intact et ' +
    'travaillez sur une copie.';
  sheet.getCell('A3').alignment = { wrapText: true, vertical: 'top' };
  sheet.mergeCells('A3:D4');
  sheet.getRow(3).height = 30;
  sheet.getRow(4).height = 30;

  sheet.getRow(6).values = ['Feuille', 'Module', 'Contenu', 'Lignes'];
  heading(sheet.getRow(6));
  const rows: [string, string, string, number | string][] = [
    [
      'ventes',
      '1, 2, 3, 5',
      'Les ventes de caisse : une ligne par vente (tableau « ventes »)',
      sales.length,
    ],
    [
      'produits',
      '1, 2, 3',
      'Code, nom, catégorie et prix (tableau « produits »). Deux produits n’ont jamais été vendus',
      products.length,
    ],
    [
      'clients',
      '2, 3',
      'Nom, ville, téléphone (parfois absent) et segment (tableau « clients »)',
      clients.length,
    ],
    [
      'calendrier',
      '3',
      'Une ligne par jour : année, trimestre, mois, jour (tableau « calendrier »)',
      calendar.length,
    ],
    [
      'ventes_brutes',
      '1, 4, 5',
      'Un fichier mal préparé, à nettoyer : doublons, textes, accents, rejets',
      mess.length,
    ],
    ['Ex 1.1', '1', 'Formules : montant remisé avec un taux fixe', discounts.rows.length],
    ['Ex 1.2', '1', 'NB.SI.ENS : commandes de « Tana » d’au moins 50 000', orders.length],
    ['Ex 1.3', '1', 'RECHERCHEV sur une table non triée', lookup.table.length],
    [
      'Résultats attendus',
      '1 à 5',
      'Les réponses chiffrées de chaque exercice, avec la méthode',
      '',
    ],
    ['Projet', '5', 'Trame du mini-projet et liste de contrôle', ''],
  ];
  rows.forEach((row, i) => {
    const cells = sheet.getRow(7 + i);
    cells.values = row;
    cells.getCell(1).value = { text: row[0], hyperlink: `#'${row[0]}'!A1` };
    cells.getCell(1).font = { color: { argb: 'FF1D4ED8' }, underline: true };
    cells.getCell(3).alignment = { wrapText: true, vertical: 'top' };
    cells.getCell(4).alignment = { horizontal: 'right' };
  });
  const after = 7 + rows.length + 1;
  sheet.getCell(`A${after}`).value = 'Pour aller plus loin';
  sheet.getCell(`A${after}`).font = { bold: true };
  [
    'Excel : transformez chaque feuille de données en tableau (Ctrl+T) s’il ne l’est pas, puis créez un tableau croisé dynamique sur « ventes ».',
    'SQL : exportez chaque feuille en CSV (UTF-8) et importez-la dans PostgreSQL ou MySQL.',
    'Power BI : Obtenir les données, Excel, puis cochez ventes, produits, clients et calendrier.',
    'Talend : exportez « ventes_brutes » en CSV (séparateur « ; », UTF-8) comme fichier d’entrée.',
  ].forEach((text, i) => {
    sheet.getCell(`A${after + 1 + i}`).value = `• ${text}`;
    sheet.getCell(`A${after + 1 + i}`).alignment = { wrapText: true, vertical: 'top' };
    sheet.mergeCells(`A${after + 1 + i}:D${after + 1 + i}`);
    sheet.getRow(after + 1 + i).height = 32;
  });
  printable(sheet);
}

/** Construit le classeur ; le même contenu à chaque appel. */
export async function buildAnalystWorkbook(): Promise<Buffer> {
  const book = new ExcelJS.Workbook();
  book.creator = 'Formeo';
  book.title = 'Classeur Data Analyst (débutant)';
  book.created = new Date(Date.UTC(2026, 11, 1));
  book.modified = book.created;
  // Excel recalcule tout à l'ouverture : les formules suivent les données.
  book.calcProperties.fullCalcOnLoad = true;
  readme(book);
  dataSheets(book);
  exerciseSheets(book);
  results(book);
  projectSheet(book);
  // La page d'accueil en tête, les données ensuite : l'ordre d'ajout est déjà celui voulu pour
  // les feuilles de données ; les exercices et résultats suivent.
  return Buffer.from(await book.xlsx.writeBuffer());
}
