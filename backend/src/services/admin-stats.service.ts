import type { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import { STAYED_STATUSES } from '../models/booking.model';
import { addDays, dateOnly, startOfDayVN, toDateString, todayVN } from '../utils/dates';
import { PUBLIC_HOMESTAY_WHERE } from '../utils/visibility';

const CHART_DAYS = 30;

/** Ngày đầu tháng này và ngày đầu tháng sau. '2026-12-22' → '2026-12-01', '2027-01-01'. */
function monthRange(today: string) {
  const firstDay = `${today.slice(0, 7)}-01`;
  const nextMonth = dateOnly(firstDay);
  nextMonth.setUTCMonth(nextMonth.getUTCMonth() + 1);
  return { firstDay, nextFirstDay: toDateString(nextMonth) };
}

/** Số đơn được đặt mỗi ngày trong 30 ngày gần nhất, ngày không có đơn vẫn có mặt với số 0. */
async function countBookingsByDay(today: string) {
  const firstDay = addDays(dateOnly(today), 1 - CHART_DAYS);
  const bookings = await prisma.booking.findMany({
    where: { createdAt: { gte: startOfDayVN(toDateString(firstDay)) } },
    select: { createdAt: true },
  });
  const bookedDates = bookings.map((booking) => todayVN(booking.createdAt));

  const result: { date: string; count: number }[] = [];
  for (let i = 0; i < CHART_DAYS; i++) {
    const date = toDateString(addDays(firstDay, i));
    result.push({ date, count: bookedDates.filter((d) => d === date).length });
  }
  return result;
}

async function sumPrice(where: Prisma.BookingWhereInput): Promise<number> {
  const result = await prisma.booking.aggregate({ _sum: { totalPrice: true }, where });
  return result._sum.totalPrice ?? 0;
}

/**
 * Tiền của các đơn nhận phòng trong tháng, tách ba phần để không gộp tiền chưa chắc có vào doanh thu:
 * - stayed: khách đã đến ở;
 * - upcoming: đã xác nhận, chưa tới ngày;
 * - unclosed: đã xác nhận, quá ngày nhận phòng mà chủ nhà chưa báo khách đến hay không.
 */
async function monthRevenue(today: string, firstDay: string, nextFirstDay: string) {
  const inMonth = { gte: dateOnly(firstDay), lt: dateOnly(nextFirstDay) };
  const [stayed, upcoming, unclosed] = await Promise.all([
    sumPrice({ status: { in: STAYED_STATUSES }, checkIn: inMonth }),
    sumPrice({ status: 'confirmed', checkIn: { ...inMonth, gte: dateOnly(today) } }),
    sumPrice({ status: 'confirmed', checkIn: { ...inMonth, lt: dateOnly(today) } }),
  ]);
  return { stayed, upcoming, unclosed };
}

export async function adminStats(now: Date = new Date()) {
  const today = todayVN(now);
  const { firstDay, nextFirstDay } = monthRange(today);

  const [guests, hosts, admins, locked, publishedHomestays, bookingsThisMonth, revenueThisMonth, bookingsByDay, pendingApprovals] =
    await Promise.all([
      prisma.user.count({ where: { role: 'guest' } }),
      prisma.user.count({ where: { role: 'host' } }),
      prisma.user.count({ where: { role: 'admin' } }),
      prisma.user.count({ where: { status: 'locked' } }),
      prisma.homestay.count({ where: PUBLIC_HOMESTAY_WHERE }),
      prisma.booking.count({ where: { createdAt: { gte: startOfDayVN(firstDay), lt: startOfDayVN(nextFirstDay) } } }),
      monthRevenue(today, firstDay, nextFirstDay),
      countBookingsByDay(today),
      prisma.approvalRequest.count({ where: { status: 'pending' } }),
    ]);

  return {
    users: { guests, hosts, admins, locked },
    publishedHomestays,
    bookingsThisMonth,
    revenueThisMonth,
    bookingsByDay,
    pendingApprovals,
  };
}
