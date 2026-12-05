import { prisma } from '../config/prisma';
import { DAY_MS, dateOnly, toDateString, todayVN } from '../utils/dates';
import { PUBLIC_HOMESTAY_WHERE } from '../utils/visibility';

const VN_OFFSET_MS = 7 * 3_600_000; // Asia/Ho_Chi_Minh has no DST
/** The instant a Vietnam calendar day starts. */
const vnDayStart = (date: string) => new Date(dateOnly(date).getTime() - VN_OFFSET_MS);

const EARNING = ['confirmed', 'checked_in', 'completed'] as const;
const CHART_DAYS = 30;

function monthBounds(today: string) {
  const [y, m] = today.split('-').map(Number);
  const first = `${y}-${String(m).padStart(2, '0')}-01`;
  const next = m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, '0')}-01`;
  return { first, next };
}

export async function adminStats(now: Date = new Date()) {
  const today = todayVN(now);
  const { first, next } = monthBounds(today);
  const days = Array.from({ length: CHART_DAYS }, (_, i) => toDateString(new Date(dateOnly(today).getTime() - (CHART_DAYS - 1 - i) * DAY_MS)));

  const [guests, hosts, locked, publishedHomestays, bookingsThisMonth, revenue, recent, pendingApprovals] = await Promise.all([
    prisma.user.count({ where: { role: 'guest' } }),
    prisma.user.count({ where: { role: 'host' } }),
    prisma.user.count({ where: { status: 'locked' } }),
    prisma.homestay.count({ where: PUBLIC_HOMESTAY_WHERE }),
    prisma.booking.count({ where: { createdAt: { gte: vnDayStart(first), lt: vnDayStart(next) } } }),
    prisma.booking.aggregate({
      _sum: { totalPrice: true },
      where: { status: { in: [...EARNING] }, checkIn: { gte: dateOnly(first), lt: dateOnly(next) } },
    }),
    prisma.booking.findMany({ where: { createdAt: { gte: vnDayStart(days[0]) } }, select: { createdAt: true } }),
    prisma.approvalRequest.count({ where: { status: 'pending' } }),
  ]);

  const perDay = new Map(days.map((d) => [d, 0]));
  for (const { createdAt } of recent) {
    const d = todayVN(createdAt);
    if (perDay.has(d)) perDay.set(d, perDay.get(d)! + 1);
  }

  return {
    users: { guests, hosts, locked },
    publishedHomestays,
    bookingsThisMonth,
    revenueThisMonth: revenue._sum.totalPrice ?? 0,
    bookingsByDay: days.map((date) => ({ date, count: perDay.get(date)! })),
    pendingApprovals,
  };
}
