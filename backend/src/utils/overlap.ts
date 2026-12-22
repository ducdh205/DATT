import type { Prisma } from '@prisma/client';
import { ACTIVE_STATUSES, BLOCKING_STATUSES } from '../models/booking.model';
import { prisma } from '../config/prisma';
import { dateOnly, todayVN } from './dates';
import { HttpError } from './http-error';

/**
 * Điều kiện tìm các đơn trùng ngày với kỳ ở [checkIn, checkOut).
 * Hai kỳ ở trùng nhau khi đơn cũ bắt đầu trước lúc mình trả phòng VÀ kết thúc sau lúc mình nhận phòng.
 * Đơn cũ trả phòng đúng ngày mình nhận phòng thì không trùng.
 */
export function overlapWhere(checkIn: Date, checkOut: Date) {
  return {
    status: { in: BLOCKING_STATUSES },
    checkIn: { lt: checkOut },
    checkOut: { gt: checkIn },
  } satisfies Prisma.BookingWhereInput;
}

/** Điều kiện tìm các khoảng chủ nhà đã chặn mà có ít nhất một đêm trong [checkIn, checkOut). */
export function blockedWhere(checkIn: Date, checkOut: Date) {
  return { firstNight: { lt: checkOut }, lastNight: { gte: checkIn } } satisfies Prisma.RoomBlockWhereInput;
}

/** Các đơn vẫn phải phục vụ: chưa tới ngày nhận phòng, hoặc khách đang ở. */
function activeFutureBookingsWhere(): Prisma.BookingWhereInput {
  return {
    OR: [{ status: { in: ACTIVE_STATUSES }, checkIn: { gte: dateOnly(todayVN()) } }, { status: 'checked_in' }],
  };
}

/** Chặn việc xóa phòng/homestay khi vẫn còn đơn sắp tới. */
export async function assertNoFutureBookings(where: Prisma.BookingWhereInput, code: string, label: string) {
  const blocking = await prisma.booking.count({ where: { ...where, ...activeFutureBookingsWhere() } });
  if (blocking > 0) throw new HttpError(409, code, `${label} còn ${blocking} đơn đặt sắp tới, không thể xóa`);
}
