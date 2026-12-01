import {
  paymentSchema,
  rejectSchema,
  roleSchema,
  STATEMENT_STATUSES,
  type AdminUser,
} from '@formeo/shared';
import { Router } from 'express';
import { z } from 'zod';
import { db } from '../../db.js';
import { conflict, notFound } from '../../lib/errors.js';
import { parse, parseId } from '../../lib/validate.js';
import { publicUserSelect, requireRole, requireUser, toUser } from '../../middleware/auth.js';
import { listStatements, payStatement, rejectStatement } from '../timesheet/timesheet.service.js';

const adminUserSelect = {
  ...publicUserSelect,
  createdAt: true,
  _count: { select: { courses: true, enrollments: true } },
} as const;

async function listUsers(): Promise<AdminUser[]> {
  const users = await db.user.findMany({
    select: adminUserSelect,
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: 500,
  });
  return users.map(({ _count, createdAt, ...user }) => ({
    ...toUser(user),
    createdAt: createdAt.toISOString(),
    courseCount: _count.courses,
    enrollmentCount: _count.enrollments,
  }));
}

export function adminRouter() {
  const router = Router();
  router.use(requireRole('ADMIN'));

  router.get('/users', async (_req, res) => {
    res.json({ items: await listUsers() });
  });

  router.patch('/users/:id/role', async (req, res) => {
    const id = parseId(req.params.id);
    const { role } = parse(roleSchema, req.body);
    // Évite qu'il ne reste plus aucun administrateur.
    if (id === requireUser(res).id) {
      throw conflict('Vous ne pouvez pas changer votre propre rôle.', 'own_role');
    }
    const { count } = await db.user.updateMany({ where: { id }, data: { role } });
    if (count === 0) throw notFound('Utilisateur introuvable.');
    res.json({ items: await listUsers() });
  });

  router.get('/statements', async (req, res) => {
    const { status } = parse(
      z.object({ status: z.enum(STATEMENT_STATUSES).optional() }),
      req.query,
    );
    res.json({ items: await listStatements({ status }) });
  });

  router.post('/statements/:id/pay', async (req, res) => {
    const id = parseId(req.params.id);
    const input = parse(paymentSchema, req.body);
    res.json({ items: await payStatement(requireUser(res), id, input) });
  });

  router.post('/statements/:id/reject', async (req, res) => {
    const id = parseId(req.params.id);
    const { reason } = parse(rejectSchema, req.body);
    res.json({ items: await rejectStatement(requireUser(res), id, reason) });
  });

  return router;
}
