import type { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import { ACTIVE_STATUSES, STAYED_STATUSES, bookingInclude, serializeWithGuest } from '../models/booking.model';
import type { AuthUser } from '../models/user.model';
import { bookingNotFound, invalidStatus } from '../utils/booking-errors';
import { addDays, dateOnly, startOfDayVN, toDateString, todayVN } from '../utils/dates';
import { pageArgs, pageMeta } from '../utils/pagination';
import type { ListAdminBookingsQuery } from '../validators/admin.validator';
import { closeWaitingRequests } from './booking-request.service';
import { idsContaining } from './text-search.service';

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

/** Gõ ngắn hơn thế này thì chỉ tìm theo khách: "Hồ" mà tìm cả homestay sẽ ra mọi nơi có chữ "Homestay" trong tên. */
const MIN_HOMESTAY_SEARCH = 3;

/** Đơn có mã, khách, homestay hoặc chủ nhà khớp với chữ admin gõ. */
async function searchWhere(text: string): Promise<Prisma.BookingWhereInput> {
  const userIds = await idsContaining('users', text);
  const matches: Prisma.BookingWhereInput[] = [
    { code: text },
    { guestId: { in: userIds } },
    { guest: { phone: { contains: text } } },
    { guestName: { contains: text } }, // khách gọi điện, chủ nhà nhập tay
    { guestPhone: { contains: text } },
    { guest: { email: { startsWith: text } } }, // chỉ so từ đầu: so ở giữa thì "Hồ" ra mọi email "@homestay..."
  ];
  if (text.length >= MIN_HOMESTAY_SEARCH) {
    matches.push(
      { room: { homestayId: { in: await idsContaining('homestays', text) } } },
      { room: { homestay: { hostId: { in: userIds } } } },
      { room: { homestay: { host: { email: { startsWith: text } } } } },
    );
  }
  return { OR: matches };
}

/** Khoảng ngày [from, to], tính cả hai đầu, theo ngày nhận phòng hoặc theo ngày đặt. */
function dateRangeWhere({ dateBy, from, to }: ListAdminBookingsQuery): Prisma.BookingWhereInput {
  if (dateBy === 'checkIn') {
    return { checkIn: { gte: from && dateOnly(from), lte: to && dateOnly(to) } };
  }
  const dayAfter = to && toDateString(addDays(dateOnly(to), 1));
  return { createdAt: { gte: from && startOfDayVN(from), lt: dayAfter && startOfDayVN(dayAfter) } };
}

const upcomingWhere = () => ({ status: { in: ACTIVE_STATUSES }, checkIn: { gte: dateOnly(todayVN()) } });

async function buildWhere(query: ListAdminBookingsQuery): Promise<Prisma.BookingWhereInput> {
  const conditions: Prisma.BookingWhereInput[] = [dateRangeWhere(query)];
  if (query.q) conditions.push(await searchWhere(query.q));
  if (query.status) conditions.push({ status: query.status });
  if (query.stage === 'upcoming') conditions.push(upcomingWhere());
  if (query.stage === 'stayed') conditions.push({ status: { in: STAYED_STATUSES } });
  if (query.homestayId) conditions.push({ room: { homestayId: query.homestayId } });
  if (query.lockedHost === 'true') {
    // Đơn sắp tới của chủ nhà bị khóa: admin cần liên hệ khách.
    conditions.push({ ...upcomingWhere(), room: { homestay: { host: { status: 'locked' } } } });
  }
  return { AND: conditions };
}

/** Việc sắp tới: ngày gần nhất đứng trước. Các trường hợp khác: mới nhất đứng trước. */
function orderOf(query: ListAdminBookingsQuery): Prisma.BookingOrderByWithRelationInput[] {
  if (query.dateBy === 'createdAt') return [{ createdAt: 'desc' }, { id: 'desc' }];
  const isPast = query.stage === 'stayed';
  const isUpcoming = query.status === 'pending' || query.stage === 'upcoming' || query.lockedHost === 'true' || query.from;
  const direction = isUpcoming && !isPast ? 'asc' : 'desc';
  return [{ checkIn: direction }, { id: direction }];
}

export async function listBookings(query: ListAdminBookingsQuery) {
  const where = await buildWhere(query);
  const [bookings, total] = await Promise.all([
    prisma.booking.findMany({
      where,
      include,
      orderBy: orderOf(query),
      ...pageArgs(query),
    }),
    prisma.booking.count({ where }),
  ]);
  return { data: bookings.map(serializeWithGuest), meta: pageMeta(query, total) };
}

export async function getBooking(id: number) {
  const booking = await prisma.booking.findUnique({ where: { id }, include });
  if (!booking) throw bookingNotFound();
  return serializeWithGuest(booking);
}

/** Admin hủy đơn chưa nhận phòng. Nếu khách đang xin hủy muộn hoặc xin đổi ngày thì đóng luôn yêu cầu đó. */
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

    await closeWaitingRequests(tx, id, admin.id, ADMIN_CANCELLED_DECISION);
    return serializeWithGuest(booking);
  });
}
