import type { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import { BLOCKING_STATUSES, bookingInclude, guestOf, serializeWithGuest } from '../models/booking.model';
import { serializeBlock } from '../models/room.model';
import type { AuthUser } from '../models/user.model';
import { addDays, dateOnly, toDateString, todayVN } from '../utils/dates';
import { blockedWhere, overlapWhere } from '../utils/overlap';
import { managedHomestaysWhere } from '../utils/ownership';
import { stayFlags } from '../utils/stay-flags';
import type { CalendarQuery, OverviewQuery } from '../validators/host.validator';
import { loadWaitingRequests } from './booking-request.service';

const homestaySelect = { ...bookingInclude.room.select.homestay.select, checkInTime: true, checkOutTime: true };

/** Như bookingInclude, thêm liên hệ của khách và giờ nhận/trả phòng. */
const deskInclude = {
  guest: { select: { id: true, name: true, phone: true } },
  room: { select: { ...bookingInclude.room.select, homestay: { select: homestaySelect } } },
} satisfies Prisma.BookingInclude;

/** Homestay người dùng quản lý; có homestayId thì chỉ một homestay đó. */
function homestayWhere(user: AuthUser, homestayId?: number): Prisma.HomestayWhereInput {
  const where = managedHomestaysWhere(user);
  if (homestayId) where.id = homestayId;
  return where;
}

/**
 * Trang "Hôm nay" của chủ nhà. Mỗi đơn chỉ nằm trong một danh sách:
 * - arrivals: đã xác nhận, đang chờ khách đến;
 * - inHouse: khách đang ở, chưa tới ngày trả;
 * - departures: khách phải trả phòng hôm nay, hoặc đã quá ngày trả.
 */
export async function hostOverview(user: AuthUser, query: OverviewQuery, now: Date = new Date()) {
  const date = query.date ?? todayVN(now);
  const day = dateOnly(date);
  const homestay = homestayWhere(user, query.homestayId);
  const room: Prisma.RoomWhereInput = { deletedAt: null, homestay };
  const activeRoom: Prisma.RoomWhereInput = { ...room, status: 'active' };
  const occupiedTonight: Prisma.BookingWhereInput = {
    status: { in: BLOCKING_STATUSES },
    checkIn: { lte: day },
    checkOut: { gt: day },
  };

  const waitingRequestsOf = await loadWaitingRequests({ homestay });
  const loadBookings = async (where: Prisma.BookingWhereInput) => {
    const bookings = await prisma.booking.findMany({
      where: { ...where, room },
      include: deskInclude,
      orderBy: { room: { name: 'asc' } },
    });
    return bookings.map((booking) => {
      const data = serializeWithGuest(booking);
      return {
        ...data,
        flags: stayFlags(data, booking.room.homestay, now),
        ...waitingRequestsOf(booking.id),
      };
    });
  };

  const [
    arrivals,
    inHouse,
    departures,
    pendingCount,
    staleConfirmedCount,
    waitingRequestCount,
    totalActiveRooms,
    freeTonight,
  ] = await Promise.all([
    loadBookings({ status: 'confirmed', checkIn: { lte: day }, checkOut: { gt: day } }),
    loadBookings({ status: 'checked_in', checkOut: { gt: day } }),
    loadBookings({ status: 'checked_in', checkOut: { lte: day } }),
    prisma.booking.count({ where: { status: 'pending', room } }),
    prisma.booking.count({ where: { status: 'confirmed', checkOut: { lte: day }, room } }),
    // Đúng những yêu cầu chủ nhà tự duyệt được ở trang "Yêu cầu của khách".
    prisma.approvalRequest.count({ where: { status: 'pending', type: { not: 'homestay_publish' }, homestay } }),
    prisma.room.count({ where: activeRoom }),
    prisma.room.count({
      where: { ...activeRoom, bookings: { none: occupiedTonight }, blocks: { none: blockedWhere(day, addDays(day, 1)) } },
    }),
  ]);

  return {
    date,
    arrivals,
    inHouse,
    departures,
    pendingCount,
    staleConfirmedCount,
    waitingRequestCount,
    freeTonight,
    totalActiveRooms,
  };
}

/** Lịch phòng: mỗi phòng một dòng, mỗi ngày một cột, kèm các đơn và những ngày đã chặn trong khoảng đang xem. */
export async function hostCalendar(user: AuthUser, query: CalendarQuery, now: Date = new Date()) {
  const today = dateOnly(todayVN(now));
  const start = query.from ? dateOnly(query.from) : today;
  const end = addDays(start, query.days);
  const days: string[] = [];
  for (let i = 0; i < query.days; i++) days.push(toDateString(addDays(start, i)));

  const rooms = await prisma.room.findMany({
    where: { deletedAt: null, homestay: homestayWhere(user, query.homestayId) },
    orderBy: [{ homestay: { name: 'asc' } }, { name: 'asc' }],
    select: {
      id: true,
      name: true,
      status: true,
      homestay: { select: { id: true, name: true } },
      blocks: { where: blockedWhere(start, end), orderBy: { firstNight: 'asc' } },
      bookings: {
        where: {
          OR: [
            overlapWhere(start, end), // đơn đang giữ phòng
            // Đơn đã xong. Bỏ đơn trả phòng sớm (ngày trả còn ở tương lai) vì các đêm còn lại đã trống.
            { status: 'completed', checkIn: { lt: end }, checkOut: { gt: start, lte: today } },
          ],
        },
        orderBy: { checkIn: 'asc' },
        select: {
          id: true,
          code: true,
          status: true,
          checkIn: true,
          checkOut: true,
          guestName: true,
          guestPhone: true,
          guest: deskInclude.guest,
        },
      },
    },
  });

  return {
    days,
    rooms: rooms.map((room) => ({
      ...room,
      blocks: room.blocks.map(serializeBlock),
      bookings: room.bookings.map((booking) => ({
        id: booking.id,
        code: booking.code,
        status: booking.status,
        checkIn: toDateString(booking.checkIn),
        checkOut: toDateString(booking.checkOut),
        guestName: guestOf(booking).name,
      })),
    })),
  };
}
