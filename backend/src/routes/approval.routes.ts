import { Router } from 'express';
import * as approval from '../controllers/approval.controller';
import { hostOrAdmin } from '../middlewares/auth.middleware';
import { validate } from '../middlewares/validate.middleware';
import { idParams } from '../utils/pagination';
import { decisionSchema, listApprovalsQuery } from '../validators/approval.validator';

/** /api/v1/approvals — HITL level 2 queue for hosts and admins. */
export function approvalRoutes(): Router {
  const router = Router();
  router.get('/', ...hostOrAdmin, validate({ query: listApprovalsQuery }), approval.list);
  router.post('/:id/approve', ...hostOrAdmin, validate({ params: idParams }), approval.approve);
  router.post('/:id/reject', ...hostOrAdmin, validate({ params: idParams, body: decisionSchema }), approval.reject);
  return router;
}
