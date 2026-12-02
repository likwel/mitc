import { Router } from 'express';
import { db } from '../../db.js';
import { forbidden, notFound } from '../../lib/errors.js';
import { requireUser } from '../../middleware/auth.js';
import { assertOpen } from '../catalog/visibility.js';
import { courseFile, XLSX_TYPE } from '../resources/resources.js';
import { exportInclude, renderCoursePdf } from './course-pdf.js';

export function exportRouter() {
  const router = Router();

  /** Réservé à qui a terminé la formation, à son formateur et aux administrateurs. */
  router.get('/courses/:slug/pdf', async (req, res) => {
    const user = requireUser(res);
    const course = await db.course.findUnique({
      where: { slug: String(req.params.slug) },
      include: exportInclude,
    });
    if (!course) throw notFound('Formation introuvable.');
    await assertOpen(db, course.id, user.id);
    const enrollment = await db.enrollment.findUnique({
      where: { userId_courseId: { userId: user.id, courseId: course.id } },
      select: { completedAt: true },
    });
    const teaches = user.role === 'ADMIN' || course.instructorId === user.id;
    // Seul un compte apprenant a pu terminer la formation.
    const completedAt = user.role === 'STUDENT' ? (enrollment?.completedAt ?? null) : null;
    if (!teaches && !completedAt) {
      throw forbidden('Terminez la formation pour la télécharger en PDF.');
    }

    const pdf = await renderCoursePdf(course, {
      name: user.name,
      completedAt,
    });
    res.attachment(`${course.slug}.pdf`).type('application/pdf').send(pdf);
  });

  /**
   * Classeurs d'exercices : pour les inscrits à la formation, son formateur et les
   * administrateurs, comme les leçons.
   */
  router.get('/courses/:slug/files/:name', async (req, res) => {
    const user = requireUser(res);
    const slug = String(req.params.slug);
    const file = courseFile(slug, String(req.params.name));
    if (!file) throw notFound('Fichier introuvable.');
    const course = await db.course.findUnique({
      where: { slug },
      select: { id: true, instructorId: true },
    });
    if (!course) throw notFound('Formation introuvable.');
    await assertOpen(db, course.id, user.id);
    const enrolled = await db.enrollment.findUnique({
      where: { userId_courseId: { userId: user.id, courseId: course.id } },
      select: { id: true },
    });
    const teaches = user.role === 'ADMIN' || course.instructorId === user.id;
    if (!enrolled && !teaches)
      throw forbidden('Inscrivez-vous à la formation pour le télécharger.');
    res
      .attachment(String(req.params.name))
      .type(XLSX_TYPE)
      .send(await file);
  });

  return router;
}
