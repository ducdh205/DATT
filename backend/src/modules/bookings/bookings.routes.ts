import { Router } from 'express';
import { ah } from '../../lib/async-handler';
import { idParams } from '../../lib/pagination';
import { requireAuth, requireRole } from '../../middleware/auth';
import { validate } from '../../middleware/validate';
import {
  createBookingSchema,
  idOrCodeParams,
  listBookingsQuery,
  reasonSchema,
  updateBookingSchema,
} from './bookings.schemas';
import * as service from './bookings.service';

/** Mounted at /api/v1/bookings. Extra routes (cancel) are added by later modules via `extend`. */
export function bookingsRoutes(extend?: (r: Router) => void): Router {
  const r = Router();
  const guest = [requireAuth, requireRole('guest')];
  const hostOrAdmin = [requireAuth, requireRole('host', 'admin')];

  r.post('/', ...guest, validate({ body: createBookingSchema }), ah(async (req, res) => {
    res.status(201).json({ data: await service.createBooking(req.user!, req.body) });
  }));

  r.get('/mine', ...guest, validate({ query: listBookingsQuery }), ah(async (req, res) => {
    res.json(await service.listMine(req.user!, req.query as never));
  }));

  r.get('/:idOrCode', requireAuth, validate({ params: idOrCodeParams }), ah(async (req, res) => {
    res.json({ data: await service.getBooking(req.user!, String(req.params.idOrCode)) });
  }));

  r.patch('/:id', ...guest, validate({ params: idParams, body: updateBookingSchema }), ah(async (req, res) => {
    res.json({ data: await service.updateBooking(req.user!, Number(req.params.id), req.body) });
  }));

  r.post('/:id/confirm', ...hostOrAdmin, validate({ params: idParams }), ah(async (req, res) => {
    res.json({ data: await service.confirmBooking(req.user!, Number(req.params.id)) });
  }));

  r.post('/:id/reject', ...hostOrAdmin, validate({ params: idParams, body: reasonSchema }), ah(async (req, res) => {
    res.json({ data: await service.rejectBooking(req.user!, Number(req.params.id), req.body.reason) });
  }));

  extend?.(r);
  return r;
}

/** Mounted at /api/v1/host. */
export function hostRoutes(): Router {
  const r = Router();
  r.get('/bookings', requireAuth, requireRole('host', 'admin'), validate({ query: listBookingsQuery }), ah(async (req, res) => {
    res.json(await service.listForHost(req.user!, req.query as never));
  }));
  return r;
}
