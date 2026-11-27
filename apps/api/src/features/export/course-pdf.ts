/** Support de formation au format PDF : présentation, sommaire, chapitres et corrigés. */
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { LEVEL_LABELS } from '@formeo/shared';
import PDFDocument from 'pdfkit';
import type { Prisma } from '../../generated/prisma/client.js';
import { colors, ensureSpace, writeMarkdown } from './markdown-pdf.js';

export const exportInclude = {
  category: { select: { name: true } },
  instructor: { select: { name: true } },
  modules: {
    orderBy: [{ position: 'asc' }, { id: 'asc' }],
    include: {
      lessons: {
        orderBy: [{ position: 'asc' }, { id: 'asc' }],
        include: {
          questions: {
            orderBy: [{ position: 'asc' }, { id: 'asc' }],
            include: { choices: { orderBy: [{ position: 'asc' }, { id: 'asc' }] } },
          },
        },
      },
    },
  },
} satisfies Prisma.CourseInclude;

export type ExportedCourse = Prisma.CourseGetPayload<{ include: typeof exportInclude }>;

// Police Unicode : les accents, flèches et symboles du contenu s'affichent correctement.
const require = createRequire(import.meta.url);
const font = (file: string) => require.resolve(`dejavu-fonts-ttf/ttf/${file}`);
const logo = fileURLToPath(new URL('../../../../web/public/logo.png', import.meta.url));

const duration = (minutes: number) => {
  const rest = minutes % 60;
  return minutes < 60
    ? `${minutes} min`
    : `${Math.floor(minutes / 60)} h${rest ? ` ${String(rest).padStart(2, '0')}` : ''}`;
};

/** Repère depuis le début de la formation, comme sur la fiche : « 7 h 40 ». */
const mark = (minutes: number) =>
  `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')}`;

export function renderCoursePdf(
  course: ExportedCourse,
  recipient: { name: string; completedAt: Date | null },
): Promise<Buffer> {
  const doc = new PDFDocument({
    size: 'A4',
    margins: { top: 56, bottom: 64, left: 56, right: 56 },
    bufferPages: true,
    info: { Title: course.title, Author: 'Formeo' },
  });
  doc.registerFont('regular', font('DejaVuSans.ttf'));
  doc.registerFont('bold', font('DejaVuSans-Bold.ttf'));
  doc.registerFont('italic', font('DejaVuSans-Oblique.ttf'));
  doc.registerFont('mono', font('DejaVuSansMono.ttf'));

  const chunks: Buffer[] = [];
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });

  const left = doc.page.margins.left;
  const width = doc.page.width - left - doc.page.margins.right;
  const minutes = course.modules
    .flatMap((m) => m.lessons)
    .reduce((total, lesson) => total + lesson.durationMinutes, 0);
  const title = (text: string, size = 18) => {
    ensureSpace(doc, 80);
    doc.font('bold').fontSize(size).fillColor(colors.ink).text(text, left, doc.y, { width });
    const y = doc.y + 4;
    doc.rect(left, y, 48, 3).fill(colors.brand);
    doc.x = left;
    doc.y = y + 16;
  };
  const line = (text: string, size = 11, color = colors.muted) =>
    doc.font('regular').fontSize(size).fillColor(color).text(text, left, doc.y, { width });

  // ---------- couverture ----------
  if (existsSync(logo)) doc.image(logo, left, 80, { width: 96 });
  doc
    .font('bold')
    .fontSize(24)
    .fillColor(colors.brand)
    .text('formeo', left + 108, 112);
  doc.y = 250;
  line(`${course.category.name} · Niveau ${LEVEL_LABELS[course.level].toLowerCase()}`, 12);
  doc.moveDown(0.6);
  doc.font('bold').fontSize(30).fillColor(colors.ink).text(course.title, left, doc.y, { width });
  doc.moveDown(0.6);
  line(course.subtitle, 14);
  doc.moveDown(2);
  line(
    `Durée : ${duration(minutes)}${course.sessionCount ? ` · ${course.sessionCount} séances` : ''}`,
  );
  line(`Formateur : ${course.instructor.name}`);
  doc.moveDown(2);
  line(
    recipient.completedAt
      ? `Support remis à ${recipient.name}, formation terminée le ${recipient.completedAt.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}.`
      : `Exemplaire de ${recipient.name}.`,
    11,
    colors.ink,
  );

  // ---------- présentation ----------
  doc.addPage();
  title('Présentation');
  if (course.description) writeMarkdown(doc, course.description);
  const list = (heading: string, items: string[]) => {
    if (items.length) {
      writeMarkdown(doc, `### ${heading}\n\n${items.map((item) => `- ${item}`).join('\n')}`);
    }
  };
  list('Objectifs', course.outcomes);
  if (course.prerequisites) writeMarkdown(doc, `### Prérequis\n\n${course.prerequisites}`);
  if (course.deliverable) writeMarkdown(doc, `### Livrable\n\n${course.deliverable}`);
  list('Outils et compétences', course.skills);

  // ---------- sommaire ----------
  doc.addPage();
  title('Sommaire');
  let clock = 0;
  const slots = course.modules.map((module) => {
    const start = clock;
    clock += module.lessons.reduce((total, lesson) => total + lesson.durationMinutes, 0);
    return `${mark(start)} → ${mark(clock)}`;
  });
  course.modules.forEach((module, i) => {
    ensureSpace(doc, 40);
    doc.font('bold').fontSize(11.5).fillColor(colors.ink);
    doc.text(`${i + 1}. ${module.title}`, left, doc.y, { width, goTo: `chapitre-${module.id}` });
    line(slots[i]!, 9.5);
    doc.moveDown(0.6);
  });

  // ---------- chapitres ----------
  course.modules.forEach((module, i) => {
    doc.addPage();
    doc.addNamedDestination(`chapitre-${module.id}`);
    line(`Chapitre ${i + 1} · ${slots[i]}`, 10, colors.brand);
    title(module.title, 20);
    for (const lesson of module.lessons) {
      ensureSpace(doc, 100);
      doc.font('bold').fontSize(13).fillColor(colors.ink);
      doc.text(lesson.title, left, doc.y, { width });
      line(duration(lesson.durationMinutes), 9);
      doc.moveDown(0.5);
      if (lesson.content) writeMarkdown(doc, lesson.content);
      if (lesson.videoUrl) {
        doc.font('regular').fontSize(10).fillColor(colors.brand);
        doc.text(`Vidéo : ${lesson.videoUrl}`, left, doc.y, { width, link: lesson.videoUrl });
      }
      // Corrigé compact : la question et sa bonne réponse.
      lesson.questions.forEach((question, q) => {
        ensureSpace(doc, 50);
        doc.font('bold').fontSize(10).fillColor(colors.ink);
        doc.text(`${q + 1}. ${question.prompt}`, left, doc.y, { width });
        const answer = question.choices.find((choice) => choice.isCorrect)?.label ?? '';
        doc.font('regular').fontSize(10).fillColor(colors.brand);
        doc.text(`✓  ${answer}`, left + 14, doc.y + 1, { width: width - 14 });
        // L'explication tirée de l'aide-mémoire répète déjà la réponse.
        if (question.explanation && !question.explanation.startsWith(`${answer} :`)) {
          doc.font('italic').fontSize(9).fillColor(colors.muted);
          doc.text(question.explanation, left + 14, doc.y + 1, { width: width - 14 });
        }
        doc.moveDown(0.5);
      });
      doc.moveDown(0.8);
    }
  });

  // ---------- pieds de page ----------
  const { start, count } = doc.bufferedPageRange();
  for (let page = start + 1; page < start + count; page++) {
    doc.switchToPage(page);
    // Écrire sous la marge ajouterait une page : on la retire le temps du pied de page.
    const margin = doc.page.margins.bottom;
    doc.page.margins.bottom = 0;
    doc.font('regular').fontSize(8).fillColor(colors.muted);
    doc.text(`Formeo · ${course.title}`, left, doc.page.height - 40, {
      width: width - 80,
      height: 12,
      ellipsis: true,
    });
    doc.text(`${page + 1} / ${count}`, left + width - 70, doc.page.height - 40, {
      width: 70,
      align: 'right',
      lineBreak: false,
    });
    doc.page.margins.bottom = margin;
  }

  doc.end();
  return done;
}
