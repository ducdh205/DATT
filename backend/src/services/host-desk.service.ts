import type { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import { BLOCKING_STATUSES, bookingInclude, serializeBooking } from '../models/booking.model';
import type { AuthUser } from '../models/user.model';
import { DAY_MS, dateOnly, toDateString, todayVN } from '../utils/dates';
import { managedHomestaysWhere } from '../utils/ownership';
import { overlapWhere } from '../utils/overlap';
import { stayFlags } from '../utils/stay-flags';
import type { CalendarQuery, OverviewQuery } from '../validators/host.validator';

/** Booking shape used by the host desk: the usual booking plus guest contact and stay flags. */
const deskInclude = {
  ...bookingInclude,
  guest: { select: { id: true, name: true, phone: true } },
  room: {
    select: {
      ...bookingInclude.room.select,
      homestay: { select: { ...bookingInclude.room.select.homestay.select, checkInTime: true, checkOutTime: true } },
    },
  },
} satisfies Prisma.BookingInclude;

type DeskBooking = Prisma.BookingGetPayload<{ include: typeof deskInclude }>;

function serializeDesk(b: DeskBooking, now: Date) {
  const s = serializeBooking(b);
  return { ...s, guest: b.guest, flags: stayFlags(s, b.room.homestay, now) };
}

/** Homestays in scope: managed by the user, optionally narrowed to one. */
function scope(user: AuthUser, homestayId?: number): Prisma.HomestayWhereInput {
  return { ...managedHomestaysWhere(user), ...(homestayId ? { id: homestayId } : {}) };
}

/**
 * Today board for `date` (default: today in Vietnam). The three lists are disjoint:
 * arrivals = confirmed with checkIn ≤ date < checkOut; inHouse = checked_in leaving after date;
 * departures = checked_in due out on or before date.
 */
export async function hostOverview(user: AuthUser, q: OverviewQuery, now: Date = new Date()) {
  const date = q.date ?? todayVN(now);
  const day = dateOnly(date);
  const room = { deletedAt: null, homestay: scope(user, q.homestayId) } satisfies Prisma.RoomWhereInput;
  const list = (where: Prisma.BookingWhereInput) =>
    prisma.booking.findMany({ where: { ...where, room }, include: deskInclude, orderBy: { room: { name: 'asc' } } });

  const [arrivals, inHouse, departures, pendingCount, staleConfirmedCount, totalActiveRooms, occupiedRooms] =
    await Promise.all([
      list({ status: 'confirmed', checkIn: { lte: day }, checkOut: { gt: day } }),
      list({ status: 'checked_in', checkOut: { gt: day } }),
      list({ status: 'checked_in', checkOut: { lte: day } }),
      prisma.booking.count({ where: { status: 'pending', room } }),
      prisma.booking.count({ where: { status: 'confirmed', checkOut: { lte: day }, room } }),
      prisma.room.count({ where: { ...room, status: 'active' } }),
      prisma.room.count({
        where: {
          ...room,
          status: 'active',
          bookings: { some: { status: { in: BLOCKING_STATUSES }, checkIn: { lte: day }, checkOut: { gt: day } } },
        },
      }),
    ]);

  const out = (bs: DeskBooking[]) => bs.map((b) => serializeDesk(b, now));
  return {
    date,
    arrivals: out(arrivals),
    inHouse: out(inHouse),
    departures: out(departures),
    pendingCount,
    staleConfirmedCount,
    freeTonight: totalActiveRooms - occupiedRooms,
    totalActiveRooms,
  };
}

/**
 * Read-only room × day grid: `days` dates from `from` (default today in Vietnam), every non-deleted room in scope
 * (ordered by homestay, then room name) with the bookings that intersect [from, from + days): those holding the
 * room, plus finished stays (not ones that left early, whose remaining nights are free again).
 */
export async function hostCalendar(user: AuthUser, q: CalendarQuery, now: Date = new Date()) {
  const start = dateOnly(q.from ?? todayVN(now));
  const days = Array.from({ length: q.days }, (_, i) => toDateString(new Date(start.getTime() + i * DAY_MS)));
  const end = new Date(start.getTime() + q.days * DAY_MS);
  const rooms = await prisma.room.findMany({
    where: { deletedAt: null, homestay: scope(user, q.homestayId) },
    orderBy: [{ homestay: { name: 'asc' } }, { name: 'asc' }],
    select: {
      id: true,
      name: true,
      status: true,
      homestay: { select: { id: true, name: true } },
      bookings: {
        where: {
          OR: [
            overlapWhere(start, end),
            { status: 'completed', checkIn: { lt: end }, checkOut: { gt: start, lte: dateOnly(todayVN(now)) } },
          ],
        },
        orderBy: { checkIn: 'asc' },
        select: { id: true, code: true, status: true, checkIn: true, checkOut: true, guest: { select: { name: true } } },
      },
    },
  });
  return {
    days,
    rooms: rooms.map(({ bookings, ...r }) => ({
      ...r,
      bookings: bookings.map(({ guest, checkIn, checkOut, ...b }) => ({
        ...b,
        checkIn: toDateString(checkIn),
        checkOut: toDateString(checkOut),
        guestName: guest.name,
      })),
    })),
  };
}
