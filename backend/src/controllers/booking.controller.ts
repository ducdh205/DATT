import * as bookingCancelService from '../services/booking-cancel.service';
import * as bookingHostService from '../services/booking-host.service';
import * as bookingListService from '../services/booking-list.service';
import * as bookingUndoService from '../services/booking-undo.service';
import * as bookingService from '../services/booking.service';
import * as phoneBookingService from '../services/phone-booking.service';
import { asyncHandler, getId, getQuery } from '../utils/request';
import { type ListBookingsQuery, threadIdHeader } from '../validators/booking.validator';

// ----- Khách -----

export const create = asyncHandler(async (req, res) => {
  res.status(201).json({ data: await bookingService.createBooking(req.user!, req.body) });
});

export const listMine = asyncHandler(async (req, res) => {
  res.json(await bookingListService.listMine(req.user!, getQuery<ListBookingsQuery>(req)));
});

export const get = asyncHandler(async (req, res) => {
  res.json({ data: await bookingService.getBooking(req.user!, req.params.idOrCode) });
});

export const update = asyncHandler(async (req, res) => {
  const booking = await bookingService.updateBooking(req.user!, getId(req), req.body);
  const httpStatus = booking.dateChangeRequest ? 202 : 200; // 202: đã nhận, còn chờ chủ nhà duyệt
  res.status(httpStatus).json({ data: booking });
});

export const cancel = asyncHandler(async (req, res) => {
  const threadId = threadIdHeader.parse(req.header('x-thread-id') || undefined);
  const result = await bookingCancelService.cancelBooking(req.user!, getId(req), req.body.reason, threadId);
  const httpStatus = result.status === 'pending_approval' ? 202 : 200; // 202: đã nhận, còn chờ chủ nhà duyệt
  res.status(httpStatus).json({ data: result });
});

export const withdraw = asyncHandler(async (req, res) => {
  res.json({ data: await bookingCancelService.withdrawRequest(req.user!, getId(req)) });
});

// ----- Chủ nhà -----

export const listForHost = asyncHandler(async (req, res) => {
  res.json(await bookingListService.listForHost(req.user!, getQuery<ListBookingsQuery>(req)));
});

export const createByHost = asyncHandler(async (req, res) => {
  res.status(201).json({ data: await phoneBookingService.createPhoneBooking(req.user!, req.body) });
});

export const confirm = asyncHandler(async (req, res) => {
  res.json({ data: await bookingHostService.confirmBooking(req.user!, getId(req)) });
});

export const reject = asyncHandler(async (req, res) => {
  res.json({ data: await bookingHostService.rejectBooking(req.user!, getId(req), req.body.reason) });
});

export const checkIn = asyncHandler(async (req, res) => {
  res.json({ data: await bookingHostService.checkInBooking(req.user!, getId(req)) });
});

export const checkOut = asyncHandler(async (req, res) => {
  res.json({ data: await bookingHostService.checkOutBooking(req.user!, getId(req)) });
});

export const noShow = asyncHandler(async (req, res) => {
  res.json({ data: await bookingHostService.markNoShow(req.user!, getId(req)) });
});

export const undo = asyncHandler(async (req, res) => {
  res.json({ data: await bookingUndoService.undoLastStep(req.user!, getId(req)) });
});

export const hostCancel = asyncHandler(async (req, res) => {
  res.json({ data: await bookingHostService.hostCancelBooking(req.user!, getId(req), req.body.reason) });
});
