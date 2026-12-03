import { Router } from 'express';
import { hostStats, reviewController } from '../controllers/review.controller';
import { guestOnly, hostOrAdmin } from '../middlewares/auth.middleware';
import { validate } from '../middlewares/validate.middleware';
import type { Notifier } from '../services/notifier.service';
import { createReviewSchema, hostStatsQuery } from '../validators/review.validator';

/** /api/v1/reviews — guests review their completed stays. */
export function reviewRoutes(notifier: Notifier): Router {
  const r = Router();
  r.post('/', ...guestOnly, validate({ body: createReviewSchema }), reviewController(notifier).create);
  return r;
}

/** /api/v1/stats — host revenue / occupancy. */
export function statsRoutes(): Router {
  const r = Router();
  r.get('/host', ...hostOrAdmin, validate({ query: hostStatsQuery }), hostStats);
  return r;
}
