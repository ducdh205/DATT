import type { ApprovalRequest } from '@prisma/client';
import { prisma } from '../config/prisma';
import { ACTIVE_STATUSES, bookingInclude, serializeBooking } from '../models/booking.model';
import type { AuthUser } from '../models/user.model';
import { bookingNotFound, invalidStatus } from '../utils/booking-errors';
import { toDateString } from '../utils/dates';
import { withBookingLock } from '../utils/db-lock';
import { HttpError } from '../utils/http-error';
import { assertNoWaitingRequest, closeWaitingRequests, hasWaitingRequest } from './booking-request.service';
import { canCancelFreely } from './free-cancellation.service';

export type CancelResult =
  | { status: 'cancelled'; booking: ReturnType<typeof serializeBooking> }
  | { status: 'pending_approval'; approvalRequest: ApprovalRequest };

/**
 * Khách hủy đơn:
 * - đơn chưa được xác nhận, còn trong hạn hủy miễn phí, hoặc homestay đã ngừng hoạt động: hủy ngay;
 * - đã quá hạn: tạo yêu cầu cho chủ nhà duyệt, đơn giữ nguyên cho tới khi có quyết định.
 *
 * threadId: cuộc chat đã gửi yêu cầu, nếu khách hủy qua trợ lý AI.
 */
export async function cancelBooking(
  user: AuthUser,
  id: number,
  reason: string | undefined,
  threadId: string | undefined,
  now: Date = new Date(),
): Promise<CancelResult> {
  const booking = await prisma.booking.findUnique({ where: { id }, include: bookingInclude });
  if (!booking || booking.guestId !== user.id) throw bookingNotFound();
  const { homestay } = booking.room;

  return withBookingLock<CancelResult>(id, async (tx) => {
    const current = await tx.booking.findUniqueOrThrow({ where: { id } });
    if (!ACTIVE_STATUSES.includes(current.status)) throw invalidStatus(current.status);

    const checkIn = toDateString(current.checkIn);
    if (await canCancelFreely(current.status, homestay, checkIn, now)) {
      const cancelled = await tx.booking.update({
        where: { id },
        data: { status: 'cancelled', statusReason: reason ?? null },
        include: bookingInclude,
      });
      await closeWaitingRequests(tx, id, user.id, 'Khách đã hủy đơn');
      return { status: 'cancelled', booking: serializeBooking(cancelled) };
    }

    await assertNoWaitingRequest(tx, id, 'late_cancellation', 'Yêu cầu hủy đơn này đang chờ chủ nhà duyệt');
    await closeWaitingRequests(tx, id, user.id, 'Khách chuyển sang xin hủy đơn'); // yêu cầu đổi ngày trước đó

    const approvalRequest = await tx.approvalRequest.create({
      data: {
        type: 'late_cancellation',
        payload: reason ? { bookingId: id, reason } : { bookingId: id },
        requestedBy: user.id,
        homestayId: homestay.id,
        threadId: threadId ?? null,
      },
    });
    return { status: 'pending_approval', approvalRequest };
  });
}

/** Khách rút lại yêu cầu hủy muộn hoặc đổi ngày đang chờ: đơn giữ nguyên như trước khi gửi. */
export async function withdrawRequest(user: AuthUser, id: number) {
  const booking = await prisma.booking.findUnique({ where: { id }, include: bookingInclude });
  if (!booking || booking.guestId !== user.id) throw bookingNotFound();

  return withBookingLock(id, async (tx) => {
    if (!(await hasWaitingRequest(tx, id))) {
      throw new HttpError(409, 'NO_WAITING_REQUEST', 'Đơn này không còn yêu cầu nào đang chờ');
    }
    await closeWaitingRequests(tx, id, user.id, 'Khách rút lại yêu cầu');
    return serializeBooking(await tx.booking.findUniqueOrThrow({ where: { id }, include: bookingInclude }));
  });
}
