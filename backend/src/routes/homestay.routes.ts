import { Router } from 'express';
import * as homestay from '../controllers/homestay.controller';
import { hostOrAdmin, optionalAuth, requireAuth, requireRole } from '../middlewares/auth.middleware';
import { validate } from '../middlewares/validate.middleware';
import { idParams } from '../utils/pagination';
import { createHomestaySchema, listHomestaysQuery, updateHomestaySchema } from '../validators/homestay.validator';
import { listReviewsQuery } from '../validators/review.validator';
import { createRoomSchema } from '../validators/room.validator';

/** /api/v1/homestays */
export function homestayRoutes(): Router {
  const router = Router();
  router.get('/', validate({ query: listHomestaysQuery }), homestay.list);
  router.get('/:id', optionalAuth, validate({ params: idParams }), homestay.get);
  router.get('/:id/similar', optionalAuth, validate({ params: idParams }), homestay.similar);
  router.get('/:id/reviews', optionalAuth, validate({ params: idParams, query: listReviewsQuery }), homestay.reviews);
  router.post('/', requireAuth, requireRole('host'), validate({ body: createHomestaySchema }), homestay.create);
  router.patch('/:id', ...hostOrAdmin, validate({ params: idParams, body: updateHomestaySchema }), homestay.update);
  router.delete('/:id', ...hostOrAdmin, validate({ params: idParams }), homestay.remove);
  router.post('/:id/resubmit', ...hostOrAdmin, validate({ params: idParams }), homestay.resubmit);
  router.post('/:id/rooms', ...hostOrAdmin, validate({ params: idParams, body: createRoomSchema }), homestay.createRoom);
  return router;
}
