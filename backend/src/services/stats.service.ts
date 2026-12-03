import type { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import type { AuthUser } from '../models/user.model';
import { dateOnly, toDateString } from '../utils/dates';
import type { HostStatsQuery } from '../validators/review.validator';

const DAY_MS = 86_400_000;
const EARNING: Prisma.BookingWhereInput['status'] = { in: ['confirmed', 'completed'] };

/**
 * Host dashboard numbers for [from, to] (inclusive calendar days), over confirmed + completed bookings:
 * - revenue / bookings / byMonth: bookings whose check-in falls in the window, grouped by check-in month;
 * - occupancyRate: booked nights inside the window ÷ (rooms × nights in the window).
 * Hosts see their own homestays, admins all.
 */
export async function hostStats(user: AuthUser, q: HostStatsQuery) {
  const from = dateOnly(q.from);
  const end = new Date(dateOnly(q.to).getTime() + DAY_MS); // exclusive
  const homestay: Prisma.HomestayWhereInput = user.role === 'admin' ? {} : { hostId: user.id };

  const [rooms, overlapping] = await Promise.all([
    prisma.room.count({ where: { deletedAt: null, homestay } }),
    prisma.booking.findMany({
      where: { status: EARNING, room: { homestay }, checkIn: { lt: end }, checkOut: { gt: from } },
      select: { checkIn: true, checkOut: true, totalPrice: true },
      orderBy: { checkIn: 'asc' },
    }),
  ]);

  let bookedNights = 0;
  const months = new Map<string, { month: string; revenue: number; bookings: number }>();
  for (const b of overlapping) {
    const start = Math.max(b.checkIn.getTime(), from.getTime());
    const stop = Math.min(b.checkOut.getTime(), end.getTime());
    bookedNights += Math.max(0, Math.round((stop - start) / DAY_MS));
    if (b.checkIn >= from && b.checkIn < end) {
      const month = toDateString(b.checkIn).slice(0, 7);
      const m = months.get(month) ?? { month, revenue: 0, bookings: 0 };
      m.revenue += b.totalPrice;
      m.bookings += 1;
      months.set(month, m);
    }
  }
  const byMonth = [...months.values()].sort((a, b) => a.month.localeCompare(b.month));
  const windowNights = Math.round((end.getTime() - from.getTime()) / DAY_MS);
  return {
    from: q.from,
    to: q.to,
    revenue: byMonth.reduce((s, m) => s + m.revenue, 0),
    bookings: byMonth.reduce((s, m) => s + m.bookings, 0),
    occupancyRate: rooms && windowNights ? Number((bookedNights / (rooms * windowNights)).toFixed(4)) : 0,
    byMonth,
  };
}
