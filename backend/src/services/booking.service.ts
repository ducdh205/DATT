import crypto from 'crypto';
import type { BookingStatus, Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import { type DateChangePayload, toDateChange } from '../models/approval.model';
import { ACTIVE_STATUSES, type BookingWithRoom, bookingInclude, serializeBooking } from '../models/booking.model';
import type { AuthUser } from '../models/user.model';
import { bookingNotFound, invalidStatus } from '../utils/booking-errors';
import { isFreeCancellation } from '../utils/cancellation';
import { dateOnly, toDateString, todayVN } from '../utils/dates';
import { withRoomLock } from '../utils/db-lock';
import { HttpError, notFound } from '../utils/http-error';
import { blockedWhere, overlapWhere } from '../utils/overlap';
import { canManage } from '../utils/ownership';
import { assertValidStay, calcTotalPrice } from '../utils/pricing';
import { isUniqueViolation } from '../utils/prisma-error';
import { HOST_STATUS_SELECT, isPublicHomestay } from '../utils/visibility';
import type { CreateBookingInput, UpdateBookingInput } from '../validators/booking.validator';
import { assertNoWaitingRequest } from './booking-request.service';
import { canCancelFreely } from './free-cancellation.service';

/** Khách xem, đặt và sửa đơn. Danh sách: booking-list. Chủ nhà xử lý: booking-host. Hủy: booking-cancel. */

const CODE_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
const MAX_CODE_TRIES = 5;

/** Mỗi đơn chờ đều giữ phòng, nên một khách không được giữ quá nhiều phòng cùng lúc. */
export const MAX_PENDING_BOOKINGS = 5;

/** Mã đơn: "HS" + 6 ký tự ngẫu nhiên, ví dụ HS7K2P9Q. */
function newCode(): string {
  let code = 'HS';
  for (let i = 0; i < 6; i++) code += CODE_CHARS[crypto.randomInt(CODE_CHARS.length)];
  return code;
}

export function assertCapacity(numGuests: number, capacity: number) {
  if (numGuests > capacity) throw new HttpError(400, 'OVER_CAPACITY', `Phòng chỉ chứa tối đa ${capacity} khách`);
}

/** Báo lỗi nếu phòng đã có đơn khác trùng ngày, hoặc chủ nhà đã chặn những ngày này. Phải gọi bên trong withRoomLock. */
export async function assertRoomFree(
  tx: Prisma.TransactionClient,
  roomId: number,
  checkIn: Date,
  checkOut: Date,
  ignoreBookingId?: number,
) {
  const overlapping = await tx.booking.count({
    where: { roomId, id: { not: ignoreBookingId }, ...overlapWhere(checkIn, checkOut) },
  });
  if (overlapping > 0) throw new HttpError(409, 'BOOKING_OVERLAP', 'Phòng đã có người đặt trong khoảng ngày này');

  const blocked = await tx.roomBlock.count({ where: { roomId, ...blockedWhere(checkIn, checkOut) } });
  if (blocked > 0) throw new HttpError(409, 'BOOKING_OVERLAP', 'Phòng không nhận khách trong khoảng ngày này');
}

type NewBooking = {
  roomId: number;
  guestId: number | null;
  guestName?: string;
  guestPhone?: string | null;
  checkIn: Date;
  checkOut: Date;
  numGuests: number;
  totalPrice: number;
  note?: string;
  status?: BookingStatus;
};

/** Lưu đơn mới. Nếu mã đơn ngẫu nhiên bị trùng (rất hiếm) thì thử lại với mã khác. */
export async function saveNewBooking(data: NewBooking) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await withRoomLock(data.roomId, async (tx) => {
        await assertRoomFree(tx, data.roomId, data.checkIn, data.checkOut);
        return tx.booking.create({ data: { ...data, code: newCode() }, include: bookingInclude });
      });
    } catch (error) {
      if (!isUniqueViolation(error) || attempt === MAX_CODE_TRIES) throw error;
    }
  }
}

async function assertFewPendingBookings(guestId: number) {
  const pending = await prisma.booking.count({ where: { guestId, status: 'pending' } });
  if (pending < MAX_PENDING_BOOKINGS) return;
  throw new HttpError(409, 'TOO_MANY_PENDING', `Bạn đang có ${pending} đơn chờ chủ nhà xác nhận. Chờ trả lời hoặc hủy bớt rồi đặt tiếp nhé.`);
}

export async function createBooking(user: AuthUser, input: CreateBookingInput) {
  assertValidStay(input.checkIn, input.checkOut, todayVN());

  const room = await prisma.room.findFirst({
    where: { id: input.roomId, deletedAt: null },
    include: { homestay: { include: HOST_STATUS_SELECT } },
  });
  if (!room || !isPublicHomestay(room.homestay)) throw notFound('Không tìm thấy phòng');
  if (room.status !== 'active') throw new HttpError(409, 'ROOM_UNAVAILABLE', 'Phòng tạm ngưng nhận khách');
  assertCapacity(input.numGuests, room.capacity);
  await assertFewPendingBookings(user.id);

  const booking = await saveNewBooking({
    roomId: room.id,
    guestId: user.id,
    checkIn: dateOnly(input.checkIn),
    checkOut: dateOnly(input.checkOut),
    numGuests: input.numGuests,
    totalPrice: calcTotalPrice(room, input.checkIn, input.checkOut).total,
    note: input.note,
  });
  return serializeBooking(booking);
}

/** Tìm theo id (12) hoặc mã đơn (HS7K2P9Q). Người xem: khách đặt đơn, chủ nhà, admin. */
export async function getBooking(user: AuthUser, idOrCode: string) {
  const isId = /^\d+$/.test(idOrCode);
  const booking = await prisma.booking.findUnique({
    where: isId ? { id: Number(idOrCode) } : { code: idOrCode.toUpperCase() },
    include: bookingInclude,
  });
  if (!booking) throw bookingNotFound();

  const canSee = booking.guestId === user.id || canManage(user, booking.room.homestay);
  if (!canSee) throw bookingNotFound(); // trả 404 chứ không phải 403, để người lạ không dò được mã đơn nào có thật
  const serialized = serializeBooking(booking);
  // Khách hủy lúc này thì được hủy ngay, hay phải chờ chủ nhà đồng ý? Trợ lý AI cần biết để ghi lên thẻ xác nhận.
  const freeCancellation = await canCancelFreely(booking.status, booking.room.homestay, serialized.checkIn, new Date());
  return { ...serialized, freeCancellation };
}

/**
 * Khách sửa đơn. Đổi ngày thì tính lại tiền.
 * Chủ nhà mới chỉ đồng ý với ngày cũ, nên đổi ngày một đơn đã xác nhận là gửi yêu cầu cho chủ nhà duyệt
 * (`dateChangeRequest`). Trong lúc chờ, và cả khi bị từ chối, khách vẫn giữ nguyên đơn với ngày cũ.
 */
export async function updateBooking(user: AuthUser, id: number, input: UpdateBookingInput) {
  const booking = await prisma.booking.findUnique({ where: { id }, include: bookingInclude });
  if (!booking || booking.guestId !== user.id) throw bookingNotFound();
  if (!ACTIVE_STATUSES.includes(booking.status)) throw invalidStatus(booking.status);

  const oldCheckIn = toDateString(booking.checkIn);
  const oldCheckOut = toDateString(booking.checkOut);
  const checkIn = input.checkIn ?? oldCheckIn;
  const checkOut = input.checkOut ?? oldCheckOut;
  const datesChanged = checkIn !== oldCheckIn || checkOut !== oldCheckOut;

  const numGuests = input.numGuests ?? booking.numGuests;
  assertCapacity(numGuests, booking.room.capacity);
  const data: Prisma.BookingUpdateInput = { numGuests, note: input.note }; // note undefined: giữ ghi chú cũ

  if (datesChanged) {
    // Hạn hủy miễn phí tính theo ngày nhận phòng. Nếu cho đổi ngày khi đã quá hạn, khách có thể dời đơn
    // sang ngày xa hơn rồi hủy miễn phí, tránh được bước chủ nhà duyệt hủy muộn.
    const policy = booking.room.homestay.cancellationPolicy;
    if (booking.status === 'confirmed' && !isFreeCancellation(policy, oldCheckIn, new Date())) {
      throw new HttpError(409, 'LATE_CHANGE', 'Đã quá hạn hủy miễn phí nên không thể đổi ngày. Bạn có thể gửi yêu cầu hủy để chủ nhà duyệt.');
    }
    assertValidStay(checkIn, checkOut, todayVN());

    const room = await prisma.room.findUniqueOrThrow({ where: { id: booking.roomId } });
    data.checkIn = dateOnly(checkIn);
    data.checkOut = dateOnly(checkOut);
    const totalPrice = calcTotalPrice(room, checkIn, checkOut).total;
    data.totalPrice = totalPrice;

    if (booking.status === 'confirmed') {
      return requestDateChange(user, booking, { bookingId: id, checkIn, checkOut, numGuests, totalPrice, note: input.note });
    }
  }

  const updated = await withRoomLock(booking.roomId, async (tx) => {
    // Đọc lại: trong lúc chờ khóa, đơn có thể đã bị hủy, được xác nhận, hoặc khách đã nhận phòng.
    const current = await tx.booking.findUniqueOrThrow({ where: { id } });
    const allowedStatuses = datesChanged ? [booking.status] : ACTIVE_STATUSES;
    if (!allowedStatuses.includes(current.status)) throw invalidStatus(current.status);
    await assertNoWaitingRequest(tx, id, 'date_change', DATE_CHANGE_WAITING);
    if (datesChanged) await assertRoomFree(tx, booking.roomId, dateOnly(checkIn), dateOnly(checkOut), id);
    return tx.booking.update({ where: { id }, data, include: bookingInclude });
  });
  return { ...serializeBooking(updated), dateChangeRequest: null };
}

const DATE_CHANGE_WAITING = 'Yêu cầu đổi ngày của đơn này đang chờ chủ nhà duyệt';

/** Gửi yêu cầu đổi ngày cho chủ nhà; đơn giữ nguyên. Chủ nhà duyệt thì approval.service mới đổi đơn. */
async function requestDateChange(user: AuthUser, booking: BookingWithRoom, change: DateChangePayload) {
  await withRoomLock(booking.roomId, async (tx) => {
    // Khóa cả đơn để chủ nhà không bấm "Đã nhận phòng" xen vào giữa lúc kiểm tra và lúc tạo yêu cầu.
    await tx.$queryRaw`SELECT id FROM bookings WHERE id = ${booking.id} FOR UPDATE`;
    const current = await tx.booking.findUniqueOrThrow({ where: { id: booking.id } });
    if (current.status !== 'confirmed') throw invalidStatus(current.status);
    await assertNoWaitingRequest(tx, booking.id, 'date_change', DATE_CHANGE_WAITING);
    await assertRoomFree(tx, booking.roomId, dateOnly(change.checkIn), dateOnly(change.checkOut), booking.id);
    await tx.approvalRequest.create({
      data: {
        type: 'date_change',
        payload: change,
        requestedBy: user.id,
        homestayId: booking.room.homestayId,
      },
    });
  });
  return { ...serializeBooking(booking), dateChangeRequest: toDateChange(change) };
}
