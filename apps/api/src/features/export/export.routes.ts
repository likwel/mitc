import { Router } from 'express';
import { db } from '../../db.js';
import { forbidden, notFound } from '../../lib/errors.js';
import { requireUser } from '../../middleware/auth.js';
import { assertOpen } from '../catalog/visibility.js';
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

  return router;
}
