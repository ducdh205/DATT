import { Router } from 'express';
import * as review from '../controllers/review.controller';
import { guestOnly, hostOrAdmin } from '../middlewares/auth.middleware';
import { validate } from '../middlewares/validate.middleware';
import { idParams } from '../utils/pagination';
import { createReviewSchema, hostStatsQuery, replySchema, updateReviewSchema } from '../validators/review.validator';

/** /api/v1/reviews — guests review their completed stays (and correct the review), hosts reply. */
export function reviewRoutes(): Router {
  const router = Router();
  router.post('/', ...guestOnly, validate({ body: createReviewSchema }), review.create);
  router.patch('/:id', ...guestOnly, validate({ params: idParams, body: updateReviewSchema }), review.update);
  router.put('/:id/reply', ...hostOrAdmin, validate({ params: idParams, body: replySchema }), review.reply);
  return router;
}

/** /api/v1/stats — host revenue / occupancy. */
export function statsRoutes(): Router {
  const router = Router();
  router.get('/host', ...hostOrAdmin, validate({ query: hostStatsQuery }), review.hostStats);
  return router;
}
