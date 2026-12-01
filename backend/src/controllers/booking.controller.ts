import { ah } from '../utils/async-handler';
import * as bookingService from '../services/booking.service';

export const create = ah(async (req, res) => {
  res.status(201).json({ data: await bookingService.createBooking(req.user!, req.body) });
});

export const listMine = ah(async (req, res) => {
  res.json(await bookingService.listMine(req.user!, req.query as never));
});

export const listForHost = ah(async (req, res) => {
  res.json(await bookingService.listForHost(req.user!, req.query as never));
});

export const get = ah(async (req, res) => {
  res.json({ data: await bookingService.getBooking(req.user!, String(req.params.idOrCode)) });
});

export const update = ah(async (req, res) => {
  res.json({ data: await bookingService.updateBooking(req.user!, Number(req.params.id), req.body) });
});

export const confirm = ah(async (req, res) => {
  res.json({ data: await bookingService.confirmBooking(req.user!, Number(req.params.id)) });
});

export const reject = ah(async (req, res) => {
  res.json({ data: await bookingService.rejectBooking(req.user!, Number(req.params.id), req.body.reason) });
});
