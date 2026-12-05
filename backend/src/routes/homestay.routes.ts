import { Router } from 'express';
import { homestayController } from '../controllers/homestay.controller';
import { hostOrAdmin, optionalAuth, requireAuth, requireRole } from '../middlewares/auth.middleware';
import { validate } from '../middlewares/validate.middleware';
import type { Notifier } from '../services/notifier.service';
import { idParams } from '../utils/pagination';
import { createHomestaySchema, listHomestaysQuery, updateHomestaySchema } from '../validators/homestay.validator';
import { listReviewsQuery } from '../validators/review.validator';
import { createRoomSchema } from '../validators/room.validator';

/** /api/v1/homestays */
export function homestayRoutes(notifier: Notifier): Router {
  const r = Router();
  const c = homestayController(notifier);

  r.get('/', validate({ query: listHomestaysQuery }), c.list);
  r.get('/:id', optionalAuth, validate({ params: idParams }), c.get);
  r.get('/:id/similar', optionalAuth, validate({ params: idParams }), c.similar);
  r.get('/:id/reviews', optionalAuth, validate({ params: idParams, query: listReviewsQuery }), c.reviews);
  r.post('/', requireAuth, requireRole('host'), validate({ body: createHomestaySchema }), c.create);
  r.patch('/:id', ...hostOrAdmin, validate({ params: idParams, body: updateHomestaySchema }), c.update);
  r.delete('/:id', ...hostOrAdmin, validate({ params: idParams }), c.remove);
  r.post('/:id/rooms', ...hostOrAdmin, validate({ params: idParams, body: createRoomSchema }), c.createRoom);
  return r;
}
