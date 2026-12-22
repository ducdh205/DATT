import crypto from 'crypto';
import { Prisma, type ApprovalRequest, type BookingStatus } from '@prisma/client';
import { isFreeCancellation } from '../utils/cancellation';
import { prisma } from '../config/prisma';
import { ACTIVE_STATUSES, bookingInclude, type BookingWithRoom, serializeBooking } from '../models/booking.model';
import type { LateCancellationPayload } from '../models/approval.model';
import type { AuthUser } from '../models/user.model';
import { dateOnly, toDateString, todayVN } from '../utils/dates';
import { HttpError, notFound } from '../utils/http-error';
import { canManage, managedHomestaysWhere } from '../utils/ownership';
import { overlapWhere } from '../utils/overlap';
import { pageArgs, pageMeta } from '../utils/pagination';
import { isUniqueViolation } from '../utils/prisma-error';
import { assertValidStay, calcTotalPrice } from '../utils/pricing';
import { HOST_STATUS_SELECT, isPublicHomestay } from '../utils/visibility';
import type { CreateBookingInput, ListBookingsQuery, UpdateBookingInput } from '../validators/booking.validator';

const overlapError = () => new HttpError(409, 'BOOKING_OVERLAP', 'Phòng đã có người đặt trong khoảng ngày này');
const overCapacity = (cap: number) => new HttpError(400, 'OVER_CAPACITY', `Phòng chỉ chứa tối đa ${cap} khách`);
export const invalidStatus = (status: string) =>
  new HttpError(409, 'INVALID_STATUS', `Không thể thực hiện với đơn ở trạng thái ${status}`);
const lateChange = () =>
  new HttpError(409, 'LATE_CHANGE', 'Đã quá hạn hủy miễn phí nên không thể đổi ngày. Bạn có thể gửi yêu cầu hủy để chủ nhà duyệt.');
const bookingNotFound = () => notFound('Không tìm thấy đơn đặt phòng');

const CODE_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
function newCode(): string {
  let s = 'HS';
  for (let i = 0; i < 6; i++) s += CODE_CHARS[crypto.randomInt(CODE_CHARS.length)];
  return s;
}

const LOCKED_TX_OPTIONS = { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted, timeout: 10_000 };

/**
 * Serialise writers per room: lock the room row, then check overlaps under READ COMMITTED
 * so the check sees bookings committed by the transaction that held the lock before us.
 */
async function withRoomLock<T>(roomId: number, fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM rooms WHERE id = ${roomId} FOR UPDATE`;
    return fn(tx);
  }, LOCKED_TX_OPTIONS);
}

const statusFilter = (q: ListBookingsQuery) => (q.status ? { status: q.status } : {});

export async function createBooking(user: AuthUser, input: CreateBookingInput) {
  assertValidStay(input.checkIn, input.checkOut, todayVN());
  const room = await prisma.room.findFirst({ where: { id: input.roomId, deletedAt: null }, include: { homestay: { include: HOST_STATUS_SELECT } } });
  if (!room || !isPublicHomestay(room.homestay)) throw notFound('Không tìm thấy phòng');
  if (room.status !== 'active') throw new HttpError(409, 'ROOM_UNAVAILABLE', 'Phòng tạm ngưng nhận khách');
  if (input.numGuests > room.capacity) throw overCapacity(room.capacity);
  const { total } = calcTotalPrice(room, input.checkIn, input.checkOut);
  const checkIn = dateOnly(input.checkIn);
  const checkOut = dateOnly(input.checkOut);

  for (let attempt = 0; ; attempt++) {
    try {
      const booking = await withRoomLock(room.id, async (tx) => {
        if (await tx.booking.count({ where: { roomId: room.id, ...overlapWhere(checkIn, checkOut) } })) throw overlapError();
        return tx.booking.create({
          data: {
            code: newCode(),
            roomId: room.id,
            guestId: user.id,
            checkIn,
            checkOut,
            numGuests: input.numGuests,
            totalPrice: total,
            note: input.note,
          },
          include: bookingInclude,
        });
      });
      return serializeBooking(booking);
    } catch (e) {
      // booking code collision (36^6 space): retry with a fresh code
      if (isUniqueViolation(e) && attempt < 4) continue;
      throw e;
    }
  }
}

function whereIdOrCode(idOrCode: string): Prisma.BookingWhereUniqueInput {
  return /^\d+$/.test(idOrCode) ? { id: Number(idOrCode) } : { code: idOrCode.toUpperCase() };
}

/** Owner guest, the homestay's host, or admin. */
function canSee(user: AuthUser, b: BookingWithRoom): boolean {
  return b.guestId === user.id || canManage(user, b.room.homestay);
}

export async function getBooking(user: AuthUser, idOrCode: string) {
  const b = await prisma.booking.findUnique({ where: whereIdOrCode(idOrCode), include: bookingInclude });
  // 404 (not 403) so other users cannot probe which bookings exist
  if (!b || !canSee(user, b)) throw bookingNotFound();
  return serializeBooking(b);
}

async function list(where: Prisma.BookingWhereInput, q: ListBookingsQuery) {
  const full = { ...where, ...statusFilter(q) };
  const [items, total] = await Promise.all([
    prisma.booking.findMany({ where: full, include: bookingInclude, orderBy: [{ checkIn: 'desc' }, { id: 'desc' }], ...pageArgs(q) }),
    prisma.booking.count({ where: full }),
  ]);
  return { data: items.map(serializeBooking), meta: pageMeta(q, total) };
}

/** Of these bookings, the ones with a late cancel waiting for the host's answer. */
async function awaitingCancelApproval(guestId: number): Promise<Set<number>> {
  const open = await prisma.approvalRequest.findMany({
    where: { type: 'late_cancellation', status: 'pending', requestedBy: guestId },
    select: { payload: true },
  });
  return new Set(open.map((a) => (a.payload as LateCancellationPayload).bookingId));
}

/** Name and phone of each booking's host, by booking id, for the stays the host has accepted. */
async function hostContacts(bookings: { id: number; status: BookingStatus; room: { homestay: { hostId: number } } }[]) {
  const accepted = bookings.filter((b) => b.status === 'confirmed' || b.status === 'checked_in');
  const hosts = await prisma.user.findMany({
    where: { id: { in: accepted.map((b) => b.room.homestay.hostId) } },
    select: { id: true, name: true, phone: true },
  });
  const byId = new Map(hosts.map(({ id, ...contact }) => [id, contact]));
  return new Map(accepted.map((b) => [b.id, byId.get(b.room.homestay.hostId) ?? null]));
}

/**
 * The guest's own bookings, each with reviewRating (null until reviewed), cancelRequested (a late cancel
 * waits for the host) and the host's contact once the host has confirmed.
 */
export async function listMine(user: AuthUser, q: ListBookingsQuery) {
  const page = await list({ guestId: user.id }, q);
  const [reviews, awaiting, hosts] = await Promise.all([
    prisma.review.findMany({
      where: { bookingId: { in: page.data.map((b) => b.id) } },
      select: { bookingId: true, rating: true },
    }),
    awaitingCancelApproval(user.id),
    hostContacts(page.data),
  ]);
  const ratings = new Map(reviews.map((r) => [r.bookingId, r.rating]));
  const data = page.data.map((b) => ({
    ...b,
    reviewRating: ratings.get(b.id) ?? null,
    cancelRequested: awaiting.has(b.id),
    host: hosts.get(b.id) ?? null,
  }));
  return { ...page, data };
}

/** Host view: like `list`, plus the guest's name and phone for check-in. */
export async function listForHost(user: AuthUser, q: ListBookingsQuery) {
  const where = { room: { homestay: managedHomestaysWhere(user) }, ...statusFilter(q) };
  const include = { ...bookingInclude, guest: { select: { id: true, name: true, phone: true } } } satisfies Prisma.BookingInclude;
  const [items, total] = await Promise.all([
    prisma.booking.findMany({ where, include, orderBy: [{ checkIn: 'desc' }, { id: 'desc' }], ...pageArgs(q) }),
    prisma.booking.count({ where }),
  ]);
  return { data: items.map((b) => ({ ...serializeBooking(b), guest: b.guest })), meta: pageMeta(q, total) };
}

export async function updateBooking(user: AuthUser, id: number, input: UpdateBookingInput) {
  const b = await prisma.booking.findUnique({ where: { id }, include: bookingInclude });
  if (!b || b.guestId !== user.id) throw bookingNotFound();
  if (!ACTIVE_STATUSES.includes(b.status)) throw invalidStatus(b.status);

  const checkIn = input.checkIn ?? toDateString(b.checkIn);
  const checkOut = input.checkOut ?? toDateString(b.checkOut);
  const datesChanged = checkIn !== toDateString(b.checkIn) || checkOut !== toDateString(b.checkOut);
  const numGuests = input.numGuests ?? b.numGuests;
  if (numGuests > b.room.capacity) throw overCapacity(b.room.capacity);

  const data: Prisma.BookingUpdateInput = { numGuests, ...(input.note !== undefined ? { note: input.note } : {}) };
  if (datesChanged) {
    // Moving the dates resets the booking to pending, which cancels for free: that must not bypass a late cancel's approval.
    if (b.status === 'confirmed' && !isFreeCancellation(b.room.homestay.cancellationPolicy, toDateString(b.checkIn), new Date())) throw lateChange();
    assertValidStay(checkIn, checkOut, todayVN());
    const room = await prisma.room.findUniqueOrThrow({ where: { id: b.roomId } });
    Object.assign(data, {
      checkIn: dateOnly(checkIn),
      checkOut: dateOnly(checkOut),
      totalPrice: calcTotalPrice(room, checkIn, checkOut).total,
      // the host agreed to the old dates only
      ...(b.status === 'confirmed' ? { status: 'pending' } : {}),
    });
  }

  const updated = await withRoomLock(b.roomId, async (tx) => {
    const fresh = await tx.booking.findUniqueOrThrow({ where: { id } });
    if (!ACTIVE_STATUSES.includes(fresh.status)) throw invalidStatus(fresh.status);
    if (datesChanged) {
      const clash = await tx.booking.count({
        where: { roomId: b.roomId, id: { not: id }, ...overlapWhere(dateOnly(checkIn), dateOnly(checkOut)) },
      });
      if (clash) throw overlapError();
    }
    return tx.booking.update({ where: { id }, data, include: bookingInclude });
  });
  return serializeBooking(updated);
}

const tooEarly = (message: string) => new HttpError(409, 'TOO_EARLY', message);
export const NO_SHOW_REASON = 'Khách không đến';

/** Load a booking the user manages (404 otherwise, like other host actions). */
async function managedBooking(user: AuthUser, id: number) {
  const b = await prisma.booking.findUnique({ where: { id }, include: bookingInclude });
  if (!b || !canManage(user, b.room.homestay)) throw bookingNotFound();
  return b;
}

/** Conditional update from `from`: a concurrent press cannot transition twice. */
async function transition(id: number, from: BookingStatus, data: Prisma.BookingUpdateManyMutationInput) {
  const { count } = await prisma.booking.updateMany({ where: { id, status: from }, data });
  if (count === 0) throw invalidStatus((await prisma.booking.findUniqueOrThrow({ where: { id } })).status);
  return serializeBooking(await prisma.booking.findUniqueOrThrow({ where: { id }, include: bookingInclude }));
}

/** Host presses "Đã nhận phòng": confirmed → checked_in, from the check-in date until the day before check-out. */
export async function checkInBooking(user: AuthUser, id: number, now: Date = new Date()) {
  const b = await managedBooking(user, id);
  const today = todayVN(now);
  if (b.status !== 'confirmed' || today >= toDateString(b.checkOut)) throw invalidStatus(b.status);
  if (today < toDateString(b.checkIn)) throw tooEarly('Chưa đến ngày nhận phòng');
  return transition(id, 'confirmed', { status: 'checked_in', checkedInAt: now });
}

/** Host presses "Đã trả phòng": checked_in (or a started confirmed stay whose check-in was never pressed) → completed. */
export async function checkOutBooking(user: AuthUser, id: number, now: Date = new Date()) {
  const b = await managedBooking(user, id);
  if (b.status === 'confirmed' && todayVN(now) < toDateString(b.checkIn)) throw tooEarly('Chưa đến ngày nhận phòng');
  if (b.status !== 'checked_in' && b.status !== 'confirmed') throw invalidStatus(b.status);
  return transition(id, b.status, { status: 'completed', checkedOutAt: now });
}

/** Host presses "Khách không đến": confirmed → cancelled with a fixed reason, from the check-in date. */
export async function markNoShow(user: AuthUser, id: number, now: Date = new Date()) {
  const b = await managedBooking(user, id);
  if (b.status !== 'confirmed') throw invalidStatus(b.status);
  if (todayVN(now) < toDateString(b.checkIn)) throw tooEarly('Chưa đến ngày nhận phòng');
  return transition(id, 'confirmed', { status: 'cancelled', statusReason: NO_SHOW_REASON });
}

export const EXPIRED_REASON = 'Quá hạn: chủ nhà chưa xác nhận trước ngày nhận phòng';

/** Pending bookings whose check-in day has passed can no longer happen: cancel them. Returns how many. */
export async function expireStalePending(now: Date = new Date()): Promise<number> {
  const { count } = await prisma.booking.updateMany({
    where: { status: 'pending', checkIn: { lt: dateOnly(todayVN(now)) } },
    data: { status: 'cancelled', statusReason: EXPIRED_REASON },
  });
  return count;
}

/** Host of the booking's homestay (or admin) moves a pending booking to `to`. */
async function decide(user: AuthUser, id: number, to: 'confirmed' | 'rejected', reason?: string) {
  await managedBooking(user, id);
  return transition(id, 'pending', { status: to, ...(reason ? { statusReason: reason } : {}) });
}

export const confirmBooking = (user: AuthUser, id: number) => decide(user, id, 'confirmed');
export const rejectBooking = (user: AuthUser, id: number, reason?: string) => decide(user, id, 'rejected', reason);

export type CancelResult =
  | { status: 'cancelled'; booking: ReturnType<typeof serializeBooking> }
  | { status: 'pending_approval'; approvalRequest: ApprovalRequest };

/**
 * Guest cancels own booking. Pending bookings, or confirmed ones still inside the policy's free window,
 * are cancelled at once. A late cancel of a confirmed booking becomes a `late_cancellation` approval
 * request for the host (HITL level 2); the booking stays confirmed until it is decided.
 */
export async function cancelBooking(
  user: AuthUser,
  id: number,
  reason: string | undefined,
  threadId: string | undefined,
  now: Date = new Date(),
): Promise<CancelResult> {
  const b = await prisma.booking.findUnique({ where: { id }, include: bookingInclude });
  if (!b || b.guestId !== user.id) throw bookingNotFound();

  return prisma.$transaction(
    async (tx) => {
      // serialise concurrent cancel requests for the same booking
      await tx.$queryRaw`SELECT id FROM bookings WHERE id = ${id} FOR UPDATE`;
      const fresh = await tx.booking.findUniqueOrThrow({ where: { id } });
      if (!ACTIVE_STATUSES.includes(fresh.status)) throw invalidStatus(fresh.status);

      const free =
        fresh.status === 'pending' ||
        isFreeCancellation(b.room.homestay.cancellationPolicy, toDateString(fresh.checkIn), now);
      if (free) {
        const booking = await tx.booking.update({
          where: { id },
          data: { status: 'cancelled', statusReason: reason ?? null },
          include: bookingInclude,
        });
        return { status: 'cancelled' as const, booking: serializeBooking(booking) };
      }

      const open = await tx.approvalRequest.findFirst({
        where: { type: 'late_cancellation', status: 'pending', payload: { path: '$.bookingId', equals: id } },
      });
      if (open) throw new HttpError(409, 'APPROVAL_PENDING', 'Yêu cầu hủy đơn này đang chờ chủ nhà duyệt');

      const approvalRequest = await tx.approvalRequest.create({
        data: {
          type: 'late_cancellation',
          payload: { bookingId: id, ...(reason ? { reason } : {}) },
          requestedBy: user.id,
          homestayId: b.room.homestay.id,
          threadId: threadId ?? null,
        },
      });
      return { status: 'pending_approval' as const, approvalRequest };
    },
    LOCKED_TX_OPTIONS,
  );
}
