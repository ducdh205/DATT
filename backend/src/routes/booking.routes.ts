import { Router } from 'express';
import * as booking from '../controllers/booking.controller';
import { listHostHomestays } from '../controllers/homestay.controller';
import * as host from '../controllers/host.controller';
import { guestOnly, hostOrAdmin, requireAuth } from '../middlewares/auth.middleware';
import { validate } from '../middlewares/validate.middleware';
import { idParams } from '../utils/pagination';
import {
  createBookingSchema,
  idOrCodeParams,
  listBookingsQuery,
  reasonSchema,
  updateBookingSchema,
} from '../validators/booking.validator';
import { calendarQuery, hostRoomsQuery, overviewQuery } from '../validators/host.validator';

/** /api/v1/bookings */
export function bookingRoutes(): Router {
  const r = Router();
  r.post('/', ...guestOnly, validate({ body: createBookingSchema }), booking.create);
  r.get('/mine', ...guestOnly, validate({ query: listBookingsQuery }), booking.listMine);
  r.get('/:idOrCode', requireAuth, validate({ params: idOrCodeParams }), booking.get);
  r.patch('/:id', ...guestOnly, validate({ params: idParams, body: updateBookingSchema }), booking.update);
  r.post('/:id/confirm', ...hostOrAdmin, validate({ params: idParams }), booking.confirm);
  r.post('/:id/reject', ...hostOrAdmin, validate({ params: idParams, body: reasonSchema }), booking.reject);
  r.post('/:id/check-in', ...hostOrAdmin, validate({ params: idParams }), booking.checkIn);
  r.post('/:id/check-out', ...hostOrAdmin, validate({ params: idParams }), booking.checkOut);
  r.post('/:id/no-show', ...hostOrAdmin, validate({ params: idParams }), booking.noShow);
  r.post('/:id/cancel', ...guestOnly, validate({ params: idParams, body: reasonSchema }), booking.cancel);
  return r;
}

/** /api/v1/host */
export function hostRoutes(): Router {
  const r = Router();
  r.get('/bookings', ...hostOrAdmin, validate({ query: listBookingsQuery }), booking.listForHost);
  r.get('/homestays', ...hostOrAdmin, listHostHomestays);
  r.get('/overview', ...hostOrAdmin, validate({ query: overviewQuery }), host.overview);
  r.get('/calendar', ...hostOrAdmin, validate({ query: calendarQuery }), host.calendar);
  r.get('/rooms', ...hostOrAdmin, validate({ query: hostRoomsQuery }), host.rooms);
  return r;
}
