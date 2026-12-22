import { Router } from 'express';
import * as review from '../controllers/review.controller';
import { guestOnly, hostOrAdmin } from '../middlewares/auth.middleware';
import { validate } from '../middlewares/validate.middleware';
import { idParams } from '../utils/pagination';
import { createReviewSchema, hostStatsQuery, replySchema } from '../validators/review.validator';

/** /api/v1/reviews — guests review their completed stays, hosts reply. */
export function reviewRoutes(): Router {
  const router = Router();
  router.post('/', ...guestOnly, validate({ body: createReviewSchema }), review.create);
  router.put('/:id/reply', ...hostOrAdmin, validate({ params: idParams, body: replySchema }), review.reply);
  return router;
}

/** /api/v1/stats — host revenue / occupancy. */
export function statsRoutes(): Router {
  const router = Router();
  router.get('/host', ...hostOrAdmin, validate({ query: hostStatsQuery }), review.hostStats);
  return router;
}
