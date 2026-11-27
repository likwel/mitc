import {
  manualEntrySchema,
  rateSchema,
  statementCreateSchema,
  timerStartSchema,
} from '@formeo/shared';
import { Router } from 'express';
import { parse, parseId } from '../../lib/validate.js';
import { requireRole, requireUser } from '../../middleware/auth.js';
import * as service from './timesheet.service.js';

/** Heures du formateur connecté : chacun ne voit et ne modifie que les siennes. */
export function timesheetRouter() {
  const router = Router();
  router.use(requireRole('INSTRUCTOR', 'ADMIN'));

  router.get('/', async (_req, res) => {
    res.json(await service.timesheet(requireUser(res).id));
  });
  router.put('/rate', async (req, res) => {
    const { hourlyRateAr } = parse(rateSchema, req.body);
    res.json(await service.setRate(requireUser(res).id, hourlyRateAr));
  });
  router.post('/timer/start', async (req, res) => {
    const input = parse(timerStartSchema, req.body);
    res.status(201).json(await service.startTimer(requireUser(res).id, input));
  });
  router.post('/timer/stop', async (_req, res) => {
    res.json(await service.stopTimer(requireUser(res).id));
  });
  router.post('/entries', async (req, res) => {
    const input = parse(manualEntrySchema, req.body);
    res.status(201).json(await service.addManualEntry(requireUser(res).id, input));
  });
  router.delete('/entries/:id', async (req, res) => {
    res.json(await service.deleteEntry(requireUser(res).id, parseId(req.params.id)));
  });

  router.get('/statements', async (_req, res) => {
    res.json({ items: await service.listStatements({ instructorId: requireUser(res).id }) });
  });
  router.post('/statements', async (req, res) => {
    const input = parse(statementCreateSchema, req.body);
    res.status(201).json({ items: await service.createStatement(requireUser(res).id, input) });
  });
  router.post('/statements/:id/received', async (req, res) => {
    const id = parseId(req.params.id);
    res.json({ items: await service.confirmReception(requireUser(res).id, id) });
  });

  return router;
}
