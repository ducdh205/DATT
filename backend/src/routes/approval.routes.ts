import { Router } from 'express';
import { approvalController } from '../controllers/approval.controller';
import { requireAuth, requireRole } from '../middlewares/auth.middleware';
import { validate } from '../middlewares/validate.middleware';
import type { Notifier } from '../services/notifier.service';
import { idParams } from '../utils/pagination';
import { decisionSchema, listApprovalsQuery } from '../validators/approval.validator';

/** /api/v1/approvals — HITL level 2 queue for hosts and admins. */
export function approvalRoutes(notifier: Notifier): Router {
  const r = Router();
  const c = approvalController(notifier);
  const hostOrAdmin = [requireAuth, requireRole('host', 'admin')];

  r.get('/', ...hostOrAdmin, validate({ query: listApprovalsQuery }), c.list);
  r.post('/:id/approve', ...hostOrAdmin, validate({ params: idParams }), c.approve);
  r.post('/:id/reject', ...hostOrAdmin, validate({ params: idParams, body: decisionSchema }), c.reject);
  return r;
}
