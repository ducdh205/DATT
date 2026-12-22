import * as bookingService from '../services/booking.service';
import { asyncHandler, getId, getQuery } from '../utils/request';
import { type ListBookingsQuery, threadIdHeader } from '../validators/booking.validator';

export const create = asyncHandler(async (req, res) => {
  res.status(201).json({ data: await bookingService.createBooking(req.user!, req.body) });
});

export const listMine = asyncHandler(async (req, res) => {
  res.json(await bookingService.listMine(req.user!, getQuery<ListBookingsQuery>(req)));
});

export const listForHost = asyncHandler(async (req, res) => {
  res.json(await bookingService.listForHost(req.user!, getQuery<ListBookingsQuery>(req)));
});

export const get = asyncHandler(async (req, res) => {
  res.json({ data: await bookingService.getBooking(req.user!, String(req.params.idOrCode)) });
});

export const update = asyncHandler(async (req, res) => {
  res.json({ data: await bookingService.updateBooking(req.user!, getId(req), req.body) });
});

export const confirm = asyncHandler(async (req, res) => {
  res.json({ data: await bookingService.confirmBooking(req.user!, getId(req)) });
});

export const cancel = asyncHandler(async (req, res) => {
  const threadId = threadIdHeader.parse(req.header('x-thread-id') || undefined);
  const result = await bookingService.cancelBooking(req.user!, getId(req), req.body.reason, threadId);
  res.status(result.status === 'pending_approval' ? 202 : 200).json({ data: result });
});

export const reject = asyncHandler(async (req, res) => {
  res.json({ data: await bookingService.rejectBooking(req.user!, getId(req), req.body.reason) });
});

export const checkIn = asyncHandler(async (req, res) => {
  res.json({ data: await bookingService.checkInBooking(req.user!, getId(req)) });
});

export const checkOut = asyncHandler(async (req, res) => {
  res.json({ data: await bookingService.checkOutBooking(req.user!, getId(req)) });
});

export const noShow = asyncHandler(async (req, res) => {
  res.json({ data: await bookingService.markNoShow(req.user!, getId(req)) });
});
