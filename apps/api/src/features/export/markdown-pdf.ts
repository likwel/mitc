/** Dessine du Markdown dans un document PDF (titres, listes, code, tableaux, texte enrichi). */
import { marked, type Token, type Tokens } from 'marked';

type Doc = PDFKit.PDFDocument;

export const colors = {
  ink: '#1b1c35',
  muted: '#5b5e7a',
  brand: '#454e9d',
  line: '#d9d8ea',
  tint: '#f3f2fb',
};

interface Run {
  text: string;
  font: 'regular' | 'bold' | 'italic' | 'mono';
}

const entities: Record<string, string> = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': '’',
};
const decode = (text: string) => text.replace(/&(amp|lt|gt|quot|#39);/g, (m) => entities[m]!);

function runs(tokens: Token[] | undefined, font: Run['font'] = 'regular'): Run[] {
  return (tokens ?? []).flatMap((token): Run[] => {
    const t = token as Tokens.Generic;
    if (t.type === 'strong') return runs(t.tokens, 'bold');
    if (t.type === 'em') return runs(t.tokens, 'italic');
    if (t.type === 'codespan') return [{ text: decode(t.text as string), font: 'mono' }];
    if (t.type === 'br') return [{ text: '\n', font }];
    if (t.tokens?.length) return runs(t.tokens, font);
    return [{ text: decode(String(t.text ?? t.raw ?? '')), font }];
  });
}

export const plain = (tokens: Token[] | undefined) =>
  runs(tokens)
    .map((run) => run.text)
    .join('');

export const bottomOf = (doc: Doc) => doc.page.height - doc.page.margins.bottom;

/** Passe à la page suivante s'il reste moins que `height` points. */
export function ensureSpace(doc: Doc, height: number) {
  if (doc.y + height > bottomOf(doc)) doc.addPage();
}

function writeRuns(doc: Doc, parts: Run[], x: number, width: number, size = 10.5) {
  const visible = parts.filter((part) => part.text);
  if (!visible.length) return;
  doc.x = x;
  visible.forEach((part, i) => {
    doc
      .font(part.font)
      .fontSize(part.font === 'mono' ? size - 1 : size)
      .fillColor(colors.ink)
      .text(part.text, { width, lineGap: 2, continued: i < visible.length - 1 });
  });
}

function codeBlock(doc: Doc, code: string, x: number, width: number) {
  doc.font('mono').fontSize(8.5);
  const pad = 8;
  const band = (height: number) => {
    ensureSpace(doc, height);
    const y = doc.y;
    doc.rect(x, y, width, height).fill(colors.tint);
    return y;
  };
  ensureSpace(doc, 40);
  band(pad);
  doc.y += pad;
  for (const line of code.split('\n')) {
    doc.font('mono').fontSize(8.5);
    const height = doc.heightOfString(line || ' ', { width: width - 2 * pad }) + 1;
    const y = band(height);
    doc.font('mono').fontSize(8.5).fillColor(colors.ink);
    doc.text(line || ' ', x + pad, y, { width: width - 2 * pad });
    doc.y = y + height;
  }
  band(pad);
  doc.y += pad;
}

function table(doc: Doc, token: Tokens.Table, x: number, width: number) {
  const count = token.header.length;
  const widths =
    count === 2 ? [width * 0.34, width * 0.66] : Array.from({ length: count }, () => width / count);
  const pad = 5;
  const header = token.header.map((c) => plain(c.tokens));

  const row = (cells: string[], isHeader: boolean) => {
    const fonts = cells.map((_, i) => (isHeader || i === 0 ? 'bold' : 'regular'));
    const height =
      Math.max(
        ...cells.map((text, i) =>
          doc
            .font(fonts[i]!)
            .fontSize(9)
            .heightOfString(text || ' ', { width: widths[i]! - 2 * pad }),
        ),
      ) +
      2 * pad;
    if (doc.y + height > bottomOf(doc)) {
      doc.addPage();
      if (!isHeader) row(header, true);
    }
    const y = doc.y;
    let left = x;
    cells.forEach((text, i) => {
      if (isHeader) doc.rect(left, y, widths[i]!, height).fill(colors.tint);
      doc.rect(left, y, widths[i]!, height).lineWidth(0.5).stroke(colors.line);
      doc.font(fonts[i]!).fontSize(9).fillColor(colors.ink);
      doc.text(text, left + pad, y + pad, { width: widths[i]! - 2 * pad });
      left += widths[i]!;
    });
    doc.x = x;
    doc.y = y + height;
  };

  // L'en-tête ne reste pas seul en bas de page.
  ensureSpace(doc, 60);
  row(header, true);
  for (const cells of token.rows)
    row(
      cells.map((c) => plain(c.tokens)),
      false,
    );
}

function blocks(doc: Doc, tokens: Token[], x: number, width: number) {
  for (const token of tokens) {
    const t = token as Tokens.Generic;
    switch (t.type) {
      case 'heading': {
        const size = t.depth <= 2 ? 13.5 : t.depth === 3 ? 11.5 : 10.5;
        ensureSpace(doc, 70);
        doc.moveDown(0.5);
        doc.font('bold').fontSize(size).fillColor(colors.brand);
        doc.text(plain(t.tokens), x, doc.y, { width });
        doc.moveDown(0.3);
        break;
      }
      case 'paragraph':
      case 'text':
        ensureSpace(doc, 20);
        writeRuns(doc, t.tokens ? runs(t.tokens) : runs([token]), x, width);
        doc.moveDown(0.5);
        break;
      case 'list': {
        const list = token as Tokens.List;
        list.items.forEach((item, i) => {
          ensureSpace(doc, 20);
          const y = doc.y;
          doc.font('bold').fontSize(10.5).fillColor(colors.brand);
          doc.text(list.ordered ? `${Number(list.start || 1) + i}.` : '•', x, y, { width: 18 });
          doc.y = y;
          blocks(doc, item.tokens, x + 18, width - 18);
          doc.y -= 3;
        });
        doc.moveDown(0.5);
        break;
      }
      case 'code': {
        // « apercu » : résultat attendu d'un exemple ; « fichier=… » : nom à créer.
        const info = String(t.lang ?? '');
        const file = /fichier=(\S+)/.exec(info)?.[1];
        const preview = info.startsWith('apercu');
        if (file || preview) {
          ensureSpace(doc, 60);
          doc.font('bold').fontSize(9.5).fillColor(colors.brand);
          doc.text(preview ? 'Aperçu' : `Fichier : ${file}`, x, doc.y, { width });
          doc.moveDown(0.3);
        }
        if (info === 'apercu') blocks(doc, marked.lexer(t.text as string), x, width);
        else if (info === 'apercu html') {
          writeRuns(
            doc,
            [{ text: 'Ouvrez le fichier dans un navigateur pour voir la page.', font: 'italic' }],
            x,
            width,
          );
          doc.moveDown(0.5);
        } else {
          codeBlock(doc, t.text as string, x, width);
          doc.moveDown(0.6);
        }
        break;
      }
      case 'table':
        table(doc, token as Tokens.Table, x, width);
        doc.moveDown(0.8);
        break;
      case 'blockquote':
        blocks(doc, t.tokens ?? [], x + 14, width - 14);
        break;
      case 'space':
      case 'hr':
        break;
      default:
        writeRuns(doc, [{ text: decode(t.raw), font: 'regular' }], x, width);
    }
  }
}

export function writeMarkdown(doc: Doc, markdown: string) {
  const x = doc.page.margins.left;
  blocks(doc, marked.lexer(markdown), x, doc.page.width - x - doc.page.margins.right);
}
