import { prisma } from '../config/prisma';
import { EARNING_STATUSES } from '../models/booking.model';
import type { AuthUser } from '../models/user.model';
import { addDays, dateOnly, DAY_MS, toDateString } from '../utils/dates';
import { managedHomestaysWhere } from '../utils/ownership';
import type { HostStatsQuery } from '../validators/review.validator';

type MonthStats = { month: string; revenue: number; bookings: number };

/** Số đêm của đơn nằm trong khoảng [from, end). */
function nightsInside(booking: { checkIn: Date; checkOut: Date }, from: Date, end: Date): number {
  const start = Math.max(booking.checkIn.getTime(), from.getTime());
  const stop = Math.min(booking.checkOut.getTime(), end.getTime());
  return Math.round((stop - start) / DAY_MS);
}

/**
 * Thống kê của chủ nhà từ ngày `from` tới hết ngày `to` (admin: mọi homestay).
 * - Doanh thu, số đơn: tính các đơn có ngày nhận phòng trong khoảng, gom theo tháng.
 * - Công suất phòng = số đêm có khách / (số phòng × số đêm trong khoảng).
 */
export async function hostStats(user: AuthUser, query: HostStatsQuery) {
  const from = dateOnly(query.from);
  const end = addDays(dateOnly(query.to), 1); // không tính ngày này
  const homestay = managedHomestaysWhere(user);

  const [roomCount, bookings] = await Promise.all([
    prisma.room.count({ where: { deletedAt: null, homestay } }),
    prisma.booking.findMany({
      where: { status: { in: EARNING_STATUSES }, room: { homestay }, checkIn: { lt: end }, checkOut: { gt: from } },
      select: { checkIn: true, checkOut: true, totalPrice: true },
      orderBy: { checkIn: 'asc' }, // nhờ vậy byMonth cũng theo thứ tự tháng
    }),
  ]);

  let bookedNights = 0;
  let revenue = 0;
  const byMonth: MonthStats[] = [];
  for (const booking of bookings) {
    bookedNights += nightsInside(booking, from, end);
    if (booking.checkIn < from) continue; // nhận phòng trước khoảng này: chỉ tính đêm, không tính doanh thu

    const month = toDateString(booking.checkIn).slice(0, 7); // '2026-03'
    let monthStats = byMonth.find((m) => m.month === month);
    if (!monthStats) {
      monthStats = { month, revenue: 0, bookings: 0 };
      byMonth.push(monthStats);
    }
    monthStats.revenue += booking.totalPrice;
    monthStats.bookings += 1;
    revenue += booking.totalPrice;
  }

  const availableNights = roomCount * Math.round((end.getTime() - from.getTime()) / DAY_MS);
  return {
    from: query.from,
    to: query.to,
    revenue,
    bookings: byMonth.reduce((sum, m) => sum + m.bookings, 0),
    occupancyRate: availableNights > 0 ? Number((bookedNights / availableNights).toFixed(4)) : 0,
    byMonth,
  };
}
