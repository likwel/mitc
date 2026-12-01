import { learnerPaymentSchema } from '@formeo/shared';
import { Router } from 'express';
import { parse, parseId } from '../../lib/validate.js';
import { requireLearner, requireRole, requireUser } from '../../middleware/auth.js';
import {
  cancelPayment,
  dashboard,
  learnerAccount,
  ownAccount,
  recordPayment,
} from './payments.service.js';

export function paymentsRouter() {
  const router = Router();
  const teaching = requireRole('INSTRUCTOR', 'ADMIN');

  router.get('/payments/dashboard', teaching, async (_req, res) => {
    res.json(await dashboard(requireUser(res)));
  });

  router.get('/learn/:slug/payments', async (req, res) => {
    res.json(await ownAccount(requireLearner(res).id, String(req.params.slug)));
  });

  router.get('/learners/:id/payments', teaching, async (req, res) => {
    res.json(await learnerAccount(requireUser(res), parseId(req.params.id)));
  });
  router.post('/learners/:id/payments', teaching, async (req, res) => {
    const input = parse(learnerPaymentSchema, req.body);
    res.status(201).json(await recordPayment(requireUser(res), parseId(req.params.id), input));
  });
  router.delete('/learners/:id/payments/:paymentId', teaching, async (req, res) => {
    res.json(
      await cancelPayment(requireUser(res), parseId(req.params.id), parseId(req.params.paymentId)),
    );
  });

  return router;
}
