/** Carnet personnel d'une formation : chacun n'y lit et n'y écrit que ses propres notes. */
import { noteSchema, type CourseNote, type User } from '@formeo/shared';
import { Router } from 'express';
import { db } from '../../db.js';
import { forbidden, notFound } from '../../lib/errors.js';
import { parse } from '../../lib/validate.js';
import { requireUser } from '../../middleware/auth.js';
import { assertOpen } from '../catalog/visibility.js';

/** La formation, si la personne la suit, l'enseigne ou administre. */
async function courseOf(user: User, slug: string): Promise<number> {
  const course = await db.course.findUnique({
    where: { slug },
    select: { id: true, instructorId: true },
  });
  if (!course) throw notFound('Formation introuvable.');
  await assertOpen(db, course.id, user.id);
  if (user.role === 'ADMIN' || course.instructorId === user.id) return course.id;
  const enrolled =
    user.role === 'STUDENT' &&
    (await db.enrollment.count({ where: { userId: user.id, courseId: course.id } }));
  if (!enrolled) throw forbidden('Inscrivez-vous à la formation pour prendre des notes.');
  return course.id;
}

const toNote = (note: { content: string; updatedAt: Date } | null): CourseNote => ({
  content: note?.content ?? '',
  updatedAt: note?.updatedAt.toISOString() ?? null,
});

export function notesRouter() {
  const router = Router();

  router.get('/courses/:slug/note', async (req, res) => {
    const user = requireUser(res);
    const courseId = await courseOf(user, String(req.params.slug));
    const note = await db.courseNote.findUnique({
      where: { userId_courseId: { userId: user.id, courseId } },
    });
    res.json(toNote(note));
  });

  router.put('/courses/:slug/note', async (req, res) => {
    const user = requireUser(res);
    const { content } = parse(noteSchema, req.body);
    const courseId = await courseOf(user, String(req.params.slug));
    const note = await db.courseNote.upsert({
      where: { userId_courseId: { userId: user.id, courseId } },
      create: { userId: user.id, courseId, content },
      update: { content },
    });
    res.json(toNote(note));
  });

  return router;
}
