import type { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import { ACTIVE_STATUSES, bookingInclude, serializeBooking } from '../models/booking.model';
import type { AuthUser } from '../models/user.model';
import { bookingNotFound, invalidStatus } from '../utils/booking-errors';
import { dateOnly, todayVN } from '../utils/dates';
import { pageArgs, pageMeta } from '../utils/pagination';
import type { ListAdminBookingsQuery } from '../validators/admin.validator';

const homestaySelect = {
  ...bookingInclude.room.select.homestay.select,
  host: { select: { id: true, name: true, status: true } },
};

/** Như bookingInclude, thêm thông tin khách và chủ nhà. */
const include = {
  guest: { select: { id: true, name: true, email: true, phone: true } },
  room: { select: { ...bookingInclude.room.select, homestay: { select: homestaySelect } } },
} satisfies Prisma.BookingInclude;

export const ADMIN_CANCEL_PREFIX = 'Admin hủy: ';
export const ADMIN_CANCELLED_DECISION = 'Đơn đã được admin hủy';

function buildWhere(query: ListAdminBookingsQuery): Prisma.BookingWhereInput {
  const conditions: Prisma.BookingWhereInput[] = [];

  if (query.q) {
    // Email chỉ so từ đầu: nếu so ở giữa thì gõ "Hồ" sẽ ra mọi email có đuôi "@homestay...".
    conditions.push({
      OR: [
        { code: query.q },
        { guest: { name: { contains: query.q } } },
        { guest: { phone: { contains: query.q } } },
        { guest: { email: { startsWith: query.q } } },
      ],
    });
  }
  if (query.status) conditions.push({ status: query.status });
  if (query.from) conditions.push({ checkIn: { gte: dateOnly(query.from) } });
  if (query.to) conditions.push({ checkIn: { lte: dateOnly(query.to) } });
  if (query.lockedHost === 'true') {
    // Đơn sắp tới của chủ nhà bị khóa: admin cần liên hệ khách.
    conditions.push({
      status: { in: ACTIVE_STATUSES },
      checkIn: { gte: dateOnly(todayVN()) },
      room: { homestay: { host: { status: 'locked' } } },
    });
  }
  return { AND: conditions };
}

export async function listBookings(query: ListAdminBookingsQuery) {
  const where = buildWhere(query);
  // Việc sắp tới: ngày gần nhất đứng trước. Các trường hợp khác: mới nhất đứng trước.
  const isUpcoming = query.status === 'pending' || query.from || query.lockedHost === 'true';
  const direction = isUpcoming ? 'asc' : 'desc';

  const [bookings, total] = await Promise.all([
    prisma.booking.findMany({
      where,
      include,
      orderBy: [{ checkIn: direction }, { id: direction }],
      ...pageArgs(query),
    }),
    prisma.booking.count({ where }),
  ]);
  return { data: bookings.map(serializeBooking), meta: pageMeta(query, total) };
}

export async function getBooking(id: number) {
  const booking = await prisma.booking.findUnique({ where: { id }, include });
  if (!booking) throw bookingNotFound();
  return serializeBooking(booking);
}

/** Admin hủy đơn chưa nhận phòng. Nếu khách đang có yêu cầu hủy muộn thì đóng luôn yêu cầu đó. */
export async function adminCancelBooking(admin: AuthUser, id: number, reason: string) {
  return prisma.$transaction(async (tx) => {
    // Điều kiện status nằm trong câu update: nếu đơn vừa được người khác xử lý thì không ghi đè lên.
    const { count } = await tx.booking.updateMany({
      where: { id, status: { in: ACTIVE_STATUSES } },
      data: { status: 'cancelled', statusReason: `${ADMIN_CANCEL_PREFIX}${reason}` },
    });
    const booking = await tx.booking.findUnique({ where: { id }, include });
    if (!booking) throw bookingNotFound();
    if (count === 0) throw invalidStatus(booking.status);

    await tx.approvalRequest.updateMany({
      where: { type: 'late_cancellation', status: 'pending', payload: { path: '$.bookingId', equals: id } },
      data: {
        status: 'rejected',
        decidedBy: admin.id,
        decisionReason: ADMIN_CANCELLED_DECISION,
        decidedAt: new Date(),
      },
    });
    return serializeBooking(booking);
  });
}
