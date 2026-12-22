import { prisma } from '../config/prisma';
import { EARNING_STATUSES } from '../models/booking.model';
import { addDays, dateOnly, toDateString, todayVN } from '../utils/dates';
import { PUBLIC_HOMESTAY_WHERE } from '../utils/visibility';

const CHART_DAYS = 30;

/** Thời điểm một ngày ở Việt Nam bắt đầu, dùng để so với cột createdAt (lưu theo giờ UTC). */
const startOfDayVN = (date: string) => new Date(`${date}T00:00:00+07:00`);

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

export async function adminStats(now: Date = new Date()) {
  const today = todayVN(now);
  const { firstDay, nextFirstDay } = monthRange(today);

  const [guests, hosts, locked, publishedHomestays, bookingsThisMonth, revenue, bookingsByDay, pendingApprovals] =
    await Promise.all([
      prisma.user.count({ where: { role: 'guest' } }),
      prisma.user.count({ where: { role: 'host' } }),
      prisma.user.count({ where: { status: 'locked' } }),
      prisma.homestay.count({ where: PUBLIC_HOMESTAY_WHERE }),
      prisma.booking.count({ where: { createdAt: { gte: startOfDayVN(firstDay), lt: startOfDayVN(nextFirstDay) } } }),
      prisma.booking.aggregate({
        _sum: { totalPrice: true },
        where: {
          status: { in: EARNING_STATUSES },
          checkIn: { gte: dateOnly(firstDay), lt: dateOnly(nextFirstDay) },
        },
      }),
      countBookingsByDay(today),
      prisma.approvalRequest.count({ where: { status: 'pending' } }),
    ]);

  return {
    users: { guests, hosts, locked },
    publishedHomestays,
    bookingsThisMonth,
    revenueThisMonth: revenue._sum.totalPrice ?? 0,
    bookingsByDay,
    pendingApprovals,
  };
}
