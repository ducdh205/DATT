import { Router } from 'express';
import { hostStats, reviewController } from '../controllers/review.controller';
import { requireAuth, requireRole } from '../middlewares/auth.middleware';
import { validate } from '../middlewares/validate.middleware';
import type { Notifier } from '../services/notifier.service';
import { createReviewSchema, hostStatsQuery } from '../validators/review.validator';

/** /api/v1/reviews — guests review their completed stays. */
export function reviewRoutes(notifier: Notifier): Router {
  const r = Router();
  r.post('/', requireAuth, requireRole('guest'), validate({ body: createReviewSchema }), reviewController(notifier).create);
  return r;
}

/** /api/v1/stats — host revenue / occupancy. */
export function statsRoutes(): Router {
  const r = Router();
  r.get('/host', requireAuth, requireRole('host', 'admin'), validate({ query: hostStatsQuery }), hostStats);
  return r;
}
