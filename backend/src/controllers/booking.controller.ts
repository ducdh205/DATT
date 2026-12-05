import { ah } from '../utils/async-handler';
import * as bookingService from '../services/booking.service';
import { threadIdHeader } from '../validators/booking.validator';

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

export const cancel = ah(async (req, res) => {
  const threadId = threadIdHeader.parse(req.header('x-thread-id') || undefined);
  const result = await bookingService.cancelBooking(req.user!, Number(req.params.id), req.body.reason, threadId);
  res.status(result.status === 'pending_approval' ? 202 : 200).json({ data: result });
});

export const reject = ah(async (req, res) => {
  res.json({ data: await bookingService.rejectBooking(req.user!, Number(req.params.id), req.body.reason) });
});

export const checkIn = ah(async (req, res) => {
  res.json({ data: await bookingService.checkInBooking(req.user!, Number(req.params.id)) });
});

export const checkOut = ah(async (req, res) => {
  res.json({ data: await bookingService.checkOutBooking(req.user!, Number(req.params.id)) });
});

export const noShow = ah(async (req, res) => {
  res.json({ data: await bookingService.markNoShow(req.user!, Number(req.params.id)) });
});
