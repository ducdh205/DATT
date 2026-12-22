import type { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import { EARNING_STATUSES } from '../models/booking.model';
import type { AuthUser } from '../models/user.model';
import { addDays, dateOnly, DAY_MS, toDateString } from '../utils/dates';
import { managedHomestaysWhere } from '../utils/ownership';
import type { HostStatsQuery } from '../validators/review.validator';

/** Tổng của một nhóm đơn. `upcomingRevenue`: phần trong `revenue` của những đơn khách chưa nhận phòng. */
type Totals = { revenue: number; upcomingRevenue: number; bookings: number };

const statsSelect = {
  checkIn: true,
  checkOut: true,
  totalPrice: true,
  status: true,
  room: { select: { homestay: { select: { id: true, name: true } } } },
} satisfies Prisma.BookingSelect;

type StatsBooking = Prisma.BookingGetPayload<{ select: typeof statsSelect }>;

/** Số đêm của đơn nằm trong khoảng [from, end). */
function nightsInside(booking: { checkIn: Date; checkOut: Date }, from: Date, end: Date): number {
  const start = Math.max(booking.checkIn.getTime(), from.getTime());
  const stop = Math.min(booking.checkOut.getTime(), end.getTime());
  return Math.round((stop - start) / DAY_MS);
}

function sumUp(bookings: StatsBooking[]): Totals {
  const totals: Totals = { revenue: 0, upcomingRevenue: 0, bookings: bookings.length };
  for (const { totalPrice, status } of bookings) {
    totals.revenue += totalPrice;
    if (status === 'confirmed') totals.upcomingRevenue += totalPrice;
  }
  return totals;
}

const monthOf = (booking: StatsBooking) => toDateString(booking.checkIn).slice(0, 7); // '2026-03'

/** Từng tháng có đơn, theo thứ tự thời gian. */
function sumByMonth(bookings: StatsBooking[]) {
  const months = [...new Set(bookings.map(monthOf))].sort();
  return months.map((month) => ({ month, ...sumUp(bookings.filter((booking) => monthOf(booking) === month)) }));
}

/** Từng homestay có đơn, nhiều tiền đứng trước. */
function sumByHomestay(bookings: StatsBooking[]) {
  const homestays = new Map(bookings.map(({ room }) => [room.homestay.id, room.homestay]));
  return [...homestays.values()]
    .map(({ id, name }) => ({ id, name, ...sumUp(bookings.filter((booking) => booking.room.homestay.id === id)) }))
    .sort((a, b) => b.revenue - a.revenue || a.id - b.id);
}

/**
 * Thống kê của chủ nhà từ ngày `from` tới hết ngày `to` (admin: mọi homestay), có thể chỉ xem một homestay.
 * - Doanh thu, số đơn: tính các đơn có ngày nhận phòng trong khoảng, gom theo tháng và theo homestay.
 * - Công suất phòng = số đêm có khách / (số phòng × số đêm trong khoảng).
 */
export async function hostStats(user: AuthUser, query: HostStatsQuery) {
  const from = dateOnly(query.from);
  const end = addDays(dateOnly(query.to), 1); // không tính ngày này
  const homestay = managedHomestaysWhere(user);
  if (query.homestayId) homestay.id = query.homestayId;

  const [roomCount, stays] = await Promise.all([
    prisma.room.count({ where: { deletedAt: null, homestay } }),
    prisma.booking.findMany({
      where: { status: { in: EARNING_STATUSES }, room: { homestay }, checkIn: { lt: end }, checkOut: { gt: from } },
      select: statsSelect,
    }),
  ]);

  const bookedNights = stays.reduce((sum, stay) => sum + nightsInside(stay, from, end), 0);
  const availableNights = roomCount * Math.round((end.getTime() - from.getTime()) / DAY_MS);
  const bookings = stays.filter((stay) => stay.checkIn >= from); // nhận phòng trước khoảng này: chỉ tính đêm, không tính doanh thu
  return {
    from: query.from,
    to: query.to,
    ...sumUp(bookings),
    occupancyRate: availableNights > 0 ? Number((bookedNights / availableNights).toFixed(4)) : 0,
    byMonth: sumByMonth(bookings),
    byHomestay: sumByHomestay(bookings),
  };
}
