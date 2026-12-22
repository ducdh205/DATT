import type { BookingStatus, Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import { bookingInclude, serializeBooking } from '../models/booking.model';
import type { AuthUser } from '../models/user.model';
import { bookingNotFound, invalidStatus } from '../utils/booking-errors';
import { dateOnly, toDateString, todayVN } from '../utils/dates';
import { HttpError } from '../utils/http-error';
import { canManage } from '../utils/ownership';
import { closeWaitingRequests } from './booking-request.service';

/**
 * Các nút chủ nhà bấm trên một đơn:
 *
 *   pending ──xác nhận──► confirmed ──nhận phòng──► checked_in ──trả phòng──► completed
 *      └────từ chối─────► rejected       └──khách không đến, chủ nhà hủy──► cancelled
 *
 * Bấm nhầm nhận phòng, trả phòng, không đến: xem booking-undo.service.
 */

export const NO_SHOW_REASON = 'Khách không đến';
export const HOST_CANCEL_PREFIX = 'Chủ nhà hủy: ';
export const EXPIRED_REASON = 'Quá hạn: chủ nhà chưa xác nhận trước ngày nhận phòng';

const CLOSED_BY_HOST_REASON = 'Chủ nhà đã xử lý đơn theo cách khác (nhận phòng, trả phòng, không đến hoặc hủy)';

const tooEarly = () => new HttpError(409, 'TOO_EARLY', 'Chưa đến ngày nhận phòng');

/** Đơn thuộc homestay mà người dùng quản lý, nếu không thì 404. */
export async function findManagedBooking(user: AuthUser, id: number) {
  const booking = await prisma.booking.findUnique({ where: { id }, include: bookingInclude });
  if (!booking || !canManage(user, booking.room.homestay)) throw bookingNotFound();
  return booking;
}

/** Đổi trạng thái, chỉ khi đơn vẫn còn ở trạng thái `from`. Nhờ vậy bấm nút hai lần thì lần sau báo lỗi. */
async function changeStatus(user: AuthUser, id: number, from: BookingStatus, data: Prisma.BookingUpdateManyMutationInput) {
  return prisma.$transaction(async (tx) => {
    const { count } = await tx.booking.updateMany({ where: { id, status: from }, data });
    const booking = await tx.booking.findUniqueOrThrow({ where: { id }, include: bookingInclude });
    if (count === 0) throw invalidStatus(booking.status);
    // Khách có thể đang xin hủy hoặc xin đổi ngày: đơn đã sang bước khác nên yêu cầu đó không còn duyệt được.
    if (from === 'confirmed') await closeWaitingRequests(tx, id, user.id, CLOSED_BY_HOST_REASON);
    return serializeBooking(booking);
  });
}

export async function confirmBooking(user: AuthUser, id: number) {
  await findManagedBooking(user, id);
  return changeStatus(user, id, 'pending', { status: 'confirmed' });
}

export async function rejectBooking(user: AuthUser, id: number, reason?: string) {
  await findManagedBooking(user, id);
  return changeStatus(user, id, 'pending', { status: 'rejected', statusReason: reason || undefined });
}

/** "Đã nhận phòng": từ ngày nhận phòng tới trước ngày trả phòng. */
export async function checkInBooking(user: AuthUser, id: number, now: Date = new Date()) {
  const booking = await findManagedBooking(user, id);
  const today = todayVN(now);
  if (booking.status !== 'confirmed' || today >= toDateString(booking.checkOut)) throw invalidStatus(booking.status);
  if (today < toDateString(booking.checkIn)) throw tooEarly();
  return changeStatus(user, id, 'confirmed', { status: 'checked_in', checkedInAt: now });
}

/** "Đã trả phòng": khách đang ở, hoặc đơn đã tới ngày ở mà chủ nhà quên bấm "Đã nhận phòng". */
export async function checkOutBooking(user: AuthUser, id: number, now: Date = new Date()) {
  const booking = await findManagedBooking(user, id);
  if (booking.status !== 'checked_in' && booking.status !== 'confirmed') throw invalidStatus(booking.status);
  if (booking.status === 'confirmed' && todayVN(now) < toDateString(booking.checkIn)) throw tooEarly();
  return changeStatus(user, id, booking.status, { status: 'completed', checkedOutAt: now });
}

/** "Khách không đến": từ ngày nhận phòng trở đi. */
export async function markNoShow(user: AuthUser, id: number, now: Date = new Date()) {
  const booking = await findManagedBooking(user, id);
  if (booking.status !== 'confirmed') throw invalidStatus(booking.status);
  if (todayVN(now) < toDateString(booking.checkIn)) throw tooEarly();
  return changeStatus(user, id, 'confirmed', { status: 'cancelled', statusReason: NO_SHOW_REASON });
}

/** Chủ nhà không đón được khách của một đơn đã xác nhận (hỏng phòng, có việc gấp). Khách sẽ thấy lý do. */
export async function hostCancelBooking(user: AuthUser, id: number, reason: string) {
  await findManagedBooking(user, id);
  return changeStatus(user, id, 'confirmed', { status: 'cancelled', statusReason: `${HOST_CANCEL_PREFIX}${reason}` });
}

/** Hủy các đơn chủ nhà chưa xác nhận mà đã qua ngày nhận phòng. Trả về số đơn bị hủy. server.ts gọi mỗi giờ. */
export async function expireStalePending(now: Date = new Date()): Promise<number> {
  const { count } = await prisma.booking.updateMany({
    where: { status: 'pending', checkIn: { lt: dateOnly(todayVN(now)) } },
    data: { status: 'cancelled', statusReason: EXPIRED_REASON },
  });
  return count;
}
