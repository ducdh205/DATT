import crypto from 'crypto';
import { Prisma, type BookingStatus } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { dateOnly, toDateString, todayVN } from '../../lib/dates';
import { HttpError, notFound } from '../../lib/http-error';
import { canManage } from '../../lib/ownership';
import { overlapWhere } from '../../lib/overlap';
import { pageArgs, pageMeta } from '../../lib/pagination';
import { assertValidStay, calcTotalPrice } from '../../lib/pricing';
import type { AuthUser } from '../../middleware/auth';
import type { CreateBookingInput, ListBookingsQuery, UpdateBookingInput } from './bookings.schemas';

export const bookingInclude = {
  room: {
    select: {
      id: true,
      name: true,
      homestayId: true,
      capacity: true,
      homestay: { select: { id: true, name: true, province: true, hostId: true, cancellationPolicy: true } },
    },
  },
} satisfies Prisma.BookingInclude;

export type BookingWithRoom = Prisma.BookingGetPayload<{ include: typeof bookingInclude }>;

export function serializeBooking(b: BookingWithRoom) {
  return { ...b, checkIn: toDateString(b.checkIn), checkOut: toDateString(b.checkOut) };
}

const overlapError = () => new HttpError(409, 'BOOKING_OVERLAP', 'Phòng đã có người đặt trong khoảng ngày này');
const overCapacity = (cap: number) => new HttpError(400, 'OVER_CAPACITY', `Phòng chỉ chứa tối đa ${cap} khách`);
export const invalidStatus = (status: string) =>
  new HttpError(409, 'INVALID_STATUS', `Không thể thực hiện với đơn ở trạng thái ${status}`);
const bookingNotFound = () => notFound('Không tìm thấy đơn đặt phòng');

const CODE_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
function newCode(): string {
  let s = 'HS';
  for (let i = 0; i < 6; i++) s += CODE_CHARS[crypto.randomInt(CODE_CHARS.length)];
  return s;
}

/**
 * Serialise writers per room: lock the room row, then check overlaps under READ COMMITTED
 * so the check sees bookings committed by the transaction that held the lock before us.
 */
async function withRoomLock<T>(roomId: number, fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
  return prisma.$transaction(
    async (tx) => {
      await tx.$queryRaw`SELECT id FROM rooms WHERE id = ${roomId} FOR UPDATE`;
      return fn(tx);
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted, timeout: 10_000 },
  );
}

export async function createBooking(user: AuthUser, input: CreateBookingInput) {
  assertValidStay(input.checkIn, input.checkOut, todayVN());
  const room = await prisma.room.findFirst({ where: { id: input.roomId, deletedAt: null }, include: { homestay: true } });
  if (!room || room.homestay.status !== 'published') throw notFound('Không tìm thấy phòng');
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
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002' && attempt < 4) continue;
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
  const full = { ...where, ...(q.status ? { status: q.status } : {}) };
  const [items, total] = await Promise.all([
    prisma.booking.findMany({ where: full, include: bookingInclude, orderBy: { checkIn: 'desc' }, ...pageArgs(q) }),
    prisma.booking.count({ where: full }),
  ]);
  return { data: items.map(serializeBooking), meta: pageMeta(q, total) };
}

export const listMine = (user: AuthUser, q: ListBookingsQuery) => list({ guestId: user.id }, q);

export const listForHost = (user: AuthUser, q: ListBookingsQuery) =>
  list(user.role === 'admin' ? {} : { room: { homestay: { hostId: user.id } } }, q);

const EDITABLE: BookingStatus[] = ['pending', 'confirmed'];

export async function updateBooking(user: AuthUser, id: number, input: UpdateBookingInput) {
  const b = await prisma.booking.findUnique({ where: { id }, include: bookingInclude });
  if (!b || b.guestId !== user.id) throw bookingNotFound();
  if (!EDITABLE.includes(b.status)) throw invalidStatus(b.status);

  const checkIn = input.checkIn ?? toDateString(b.checkIn);
  const checkOut = input.checkOut ?? toDateString(b.checkOut);
  const datesChanged = checkIn !== toDateString(b.checkIn) || checkOut !== toDateString(b.checkOut);
  const numGuests = input.numGuests ?? b.numGuests;
  if (numGuests > b.room.capacity) throw overCapacity(b.room.capacity);

  const data: Prisma.BookingUpdateInput = { numGuests, ...(input.note !== undefined ? { note: input.note } : {}) };
  if (datesChanged) {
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
    if (!EDITABLE.includes(fresh.status)) throw invalidStatus(fresh.status);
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

/** Host of the booking's homestay (or admin) moves a pending booking to `to`. */
async function decide(user: AuthUser, id: number, to: 'confirmed' | 'rejected', reason?: string) {
  const b = await prisma.booking.findUnique({ where: { id }, include: bookingInclude });
  if (!b || !canManage(user, b.room.homestay)) throw bookingNotFound();
  // conditional update: a concurrent cancel/confirm cannot be overwritten
  const { count } = await prisma.booking.updateMany({
    where: { id, status: 'pending' },
    data: { status: to, ...(reason ? { statusReason: reason } : {}) },
  });
  if (count === 0) throw invalidStatus((await prisma.booking.findUniqueOrThrow({ where: { id } })).status);
  return serializeBooking(await prisma.booking.findUniqueOrThrow({ where: { id }, include: bookingInclude }));
}

export const confirmBooking = (user: AuthUser, id: number) => decide(user, id, 'confirmed');
export const rejectBooking = (user: AuthUser, id: number, reason?: string) => decide(user, id, 'rejected', reason);
