import { Router } from 'express';
import * as booking from '../controllers/booking.controller';
import * as homestay from '../controllers/homestay.controller';
import * as host from '../controllers/host.controller';
import * as review from '../controllers/review.controller';
import { guestOnly, hostOrAdmin, requireAuth } from '../middlewares/auth.middleware';
import { validate } from '../middlewares/validate.middleware';
import { idParams } from '../utils/pagination';
import { requiredReasonSchema } from '../validators/admin.validator';
import {
  createBookingSchema,
  idOrCodeParams,
  listBookingsQuery,
  phoneBookingSchema,
  reasonSchema,
  updateBookingSchema,
} from '../validators/booking.validator';
import { calendarQuery, hostRoomsQuery, overviewQuery } from '../validators/host.validator';
import { hostReviewsQuery } from '../validators/review.validator';

/** /api/v1/bookings */
export function bookingRoutes(): Router {
  const router = Router();
  router.post('/', ...guestOnly, validate({ body: createBookingSchema }), booking.create);
  router.get('/mine', ...guestOnly, validate({ query: listBookingsQuery }), booking.listMine);
  router.get('/:idOrCode', requireAuth, validate({ params: idOrCodeParams }), booking.get);
  router.patch('/:id', ...guestOnly, validate({ params: idParams, body: updateBookingSchema }), booking.update);
  router.post('/:id/confirm', ...hostOrAdmin, validate({ params: idParams }), booking.confirm);
  router.post('/:id/reject', ...hostOrAdmin, validate({ params: idParams, body: reasonSchema }), booking.reject);
  router.post('/:id/check-in', ...hostOrAdmin, validate({ params: idParams }), booking.checkIn);
  router.post('/:id/check-out', ...hostOrAdmin, validate({ params: idParams }), booking.checkOut);
  router.post('/:id/no-show', ...hostOrAdmin, validate({ params: idParams }), booking.noShow);
  router.post('/:id/undo', ...hostOrAdmin, validate({ params: idParams }), booking.undo);
  router.post('/:id/host-cancel', ...hostOrAdmin, validate({ params: idParams, body: requiredReasonSchema }), booking.hostCancel);
  router.post('/:id/cancel', ...guestOnly, validate({ params: idParams, body: reasonSchema }), booking.cancel);
  router.post('/:id/withdraw', ...guestOnly, validate({ params: idParams }), booking.withdraw);
  return router;
}

/** /api/v1/host */
export function hostRoutes(): Router {
  const router = Router();
  router.get('/bookings', ...hostOrAdmin, validate({ query: listBookingsQuery }), booking.listForHost);
  router.post('/bookings', ...hostOrAdmin, validate({ body: phoneBookingSchema }), booking.createByHost);
  router.get('/homestays', ...hostOrAdmin, homestay.listForHost);
  router.get('/overview', ...hostOrAdmin, validate({ query: overviewQuery }), host.overview);
  router.get('/calendar', ...hostOrAdmin, validate({ query: calendarQuery }), host.calendar);
  router.get('/rooms', ...hostOrAdmin, validate({ query: hostRoomsQuery }), host.rooms);
  router.get('/reviews', ...hostOrAdmin, validate({ query: hostReviewsQuery }), review.listForHost);
  return router;
}
