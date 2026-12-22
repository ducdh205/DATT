import type { Booking, Prisma } from '@prisma/client';
import { bookingInclude, serializeBooking } from '../models/booking.model';
import type { AuthUser } from '../models/user.model';
import { invalidStatus } from '../utils/booking-errors';
import { withRoomLock } from '../utils/db-lock';
import { HttpError } from '../utils/http-error';
import { findManagedBooking, NO_SHOW_REASON } from './booking-host.service';
import { assertRoomFree } from './booking.service';

/** Chủ nhà bấm nhầm "Nhận phòng", "Trả phòng" hoặc "Không đến" thì quay lại được trong 24 giờ. */
const UNDO_MS = 24 * 3_600_000;

type LastStep = { doneAt: Date | null; before: Prisma.BookingUpdateManyMutationInput };

/** Bước chủ nhà vừa bấm, và đơn trông thế nào trước bước đó. null nếu không có gì để hoàn tác. */
function lastStepOf(booking: Booking): LastStep | null {
  if (booking.status === 'checked_in') {
    return { doneAt: booking.checkedInAt, before: { status: 'confirmed', checkedInAt: null } };
  }
  if (booking.status === 'completed') {
    // Chủ nhà có thể quên bấm "Nhận phòng" mà bấm thẳng "Trả phòng".
    return { doneAt: booking.checkedOutAt, before: { status: booking.checkedInAt ? 'checked_in' : 'confirmed', checkedOutAt: null } };
  }
  if (booking.status === 'cancelled' && booking.statusReason === NO_SHOW_REASON) {
    return { doneAt: booking.updatedAt, before: { status: 'confirmed', statusReason: null } };
  }
  return null;
}

export async function undoLastStep(user: AuthUser, id: number, now: Date = new Date()) {
  const { roomId } = await findManagedBooking(user, id);
  // Khóa phòng: đơn sắp giữ lại các đêm này, trong lúc đó không ai được đặt chen vào.
  return withRoomLock(roomId, async (tx) => {
    const booking = await tx.booking.findUniqueOrThrow({ where: { id }, include: { review: { select: { id: true } } } });
    const step = lastStepOf(booking);
    if (!step) throw invalidStatus(booking.status);
    if (!step.doneAt || now.getTime() - step.doneAt.getTime() > UNDO_MS) {
      throw new HttpError(409, 'UNDO_EXPIRED', 'Chỉ hoàn tác được trong 24 giờ');
    }
    if (booking.review) throw new HttpError(409, 'REVIEW_EXISTS', 'Khách đã đánh giá kỳ ở này nên không hoàn tác được');
    await assertRoomFree(tx, roomId, booking.checkIn, booking.checkOut, id);

    const { count } = await tx.booking.updateMany({ where: { id, status: booking.status }, data: step.before });
    if (count === 0) throw invalidStatus(booking.status);
    return serializeBooking(await tx.booking.findUniqueOrThrow({ where: { id }, include: bookingInclude }));
  });
}
