import { Router } from 'express';
import * as booking from '../controllers/booking.controller';
import { listHostHomestays } from '../controllers/homestay.controller';
import { requireAuth, requireRole } from '../middlewares/auth.middleware';
import { validate } from '../middlewares/validate.middleware';
import { idParams } from '../utils/pagination';
import {
  createBookingSchema,
  idOrCodeParams,
  listBookingsQuery,
  reasonSchema,
  updateBookingSchema,
} from '../validators/booking.validator';

const guest = [requireAuth, requireRole('guest')];
const hostOrAdmin = [requireAuth, requireRole('host', 'admin')];

/** /api/v1/bookings */
export function bookingRoutes(): Router {
  const r = Router();
  r.post('/', ...guest, validate({ body: createBookingSchema }), booking.create);
  r.get('/mine', ...guest, validate({ query: listBookingsQuery }), booking.listMine);
  r.get('/:idOrCode', requireAuth, validate({ params: idOrCodeParams }), booking.get);
  r.patch('/:id', ...guest, validate({ params: idParams, body: updateBookingSchema }), booking.update);
  r.post('/:id/confirm', ...hostOrAdmin, validate({ params: idParams }), booking.confirm);
  r.post('/:id/reject', ...hostOrAdmin, validate({ params: idParams, body: reasonSchema }), booking.reject);
  r.post('/:id/cancel', ...guest, validate({ params: idParams, body: reasonSchema }), booking.cancel);
  return r;
}

/** /api/v1/host */
export function hostRoutes(): Router {
  const r = Router();
  r.get('/bookings', ...hostOrAdmin, validate({ query: listBookingsQuery }), booking.listForHost);
  r.get('/homestays', ...hostOrAdmin, listHostHomestays);
  return r;
}
