import type { Prisma } from '@prisma/client';
import { ACTIVE_STATUSES, BLOCKING_STATUSES } from '../models/booking.model';
import { prisma } from '../config/prisma';
import { dateOnly, todayVN } from './dates';
import { HttpError } from './http-error';

/**
 * Bookings that block the stay [checkIn, checkOut): blocking (pending/confirmed/checked_in) and
 * a.checkIn < checkOut && a.checkOut > checkIn. A check-out on the new check-in day does not overlap.
 */
export function overlapWhere(checkIn: Date, checkOut: Date) {
  return {
    status: { in: BLOCKING_STATUSES },
    checkIn: { lt: checkOut },
    checkOut: { gt: checkIn },
  } satisfies Prisma.BookingWhereInput;
}

/** Bookings that still have to be honoured: pending/confirmed not yet started, or a guest staying right now. */
function activeFutureBookingsWhere(): Prisma.BookingWhereInput {
  return {
    OR: [{ status: { in: ACTIVE_STATUSES }, checkIn: { gte: dateOnly(todayVN()) } }, { status: 'checked_in' }],
  };
}

/** 409 `code` when bookings matching `where` are still upcoming ("<label> còn N đơn đặt sắp tới"). */
export async function assertNoFutureBookings(where: Prisma.BookingWhereInput, code: string, label: string) {
  const blocking = await prisma.booking.count({ where: { ...where, ...activeFutureBookingsWhere() } });
  if (blocking > 0) throw new HttpError(409, code, `${label} còn ${blocking} đơn đặt sắp tới, không thể xóa`);
}
