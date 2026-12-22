import type { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import { ACTIVE_STATUSES, bookingInclude, serializeBooking } from '../models/booking.model';
import type { AuthUser } from '../models/user.model';
import { dateOnly, todayVN } from '../utils/dates';
import { notFound } from '../utils/http-error';
import { pageArgs, pageMeta } from '../utils/pagination';
import type { ListAdminBookingsQuery } from '../validators/admin.validator';
import { invalidStatus } from './booking.service';

const include = {
  ...bookingInclude,
  guest: { select: { id: true, name: true, email: true, phone: true } },
  room: {
    select: {
      ...bookingInclude.room.select,
      homestay: { select: { ...bookingInclude.room.select.homestay.select, host: { select: { id: true, name: true, status: true } } } },
    },
  },
} satisfies Prisma.BookingInclude;

export const ADMIN_CANCEL_PREFIX = 'Admin hủy: ';
export const ADMIN_CANCELLED_DECISION = 'Đơn đã được admin hủy';

export async function listBookings(q: ListAdminBookingsQuery) {
  const and: Prisma.BookingWhereInput[] = [];
  // Compares ignore case and accents (ci collation). Emails match from their start only: "Hồ" would otherwise find every "@homestay...".
  if (q.q) and.push({ OR: [{ code: q.q }, { guest: { OR: [{ name: { contains: q.q } }, { phone: { contains: q.q } }, { email: { startsWith: q.q } }] } }] });
  if (q.status) and.push({ status: q.status });
  if (q.from || q.to) and.push({ checkIn: { ...(q.from ? { gte: dateOnly(q.from) } : {}), ...(q.to ? { lte: dateOnly(q.to) } : {}) } });
  if (q.lockedHost === 'true') {
    and.push({
      status: { in: ACTIVE_STATUSES },
      checkIn: { gte: dateOnly(todayVN()) },
      room: { homestay: { host: { status: 'locked' } } },
    });
  }
  const where: Prisma.BookingWhereInput = { AND: and };
  // Work still to come reads soonest first; everything else newest first.
  const dir = q.status === 'pending' || q.from || q.lockedHost === 'true' ? 'asc' : 'desc';
  const [rows, total] = await Promise.all([
    prisma.booking.findMany({ where, include, orderBy: [{ checkIn: dir }, { id: dir }], ...pageArgs(q) }),
    prisma.booking.count({ where }),
  ]);
  return { data: rows.map(serializeBooking), meta: pageMeta(q, total) };
}

export async function getBooking(id: number) {
  const b = await prisma.booking.findUnique({ where: { id }, include });
  if (!b) throw notFound('Không tìm thấy đơn đặt phòng');
  return serializeBooking(b);
}

/**
 * pending/confirmed → cancelled with "Admin hủy: <reason>". Conditional on the old status, so a concurrent
 * confirm/cancel/check-in cannot be overwritten; the guest's pending late-cancel request is closed too.
 */
export async function adminCancelBooking(admin: AuthUser, id: number, reason: string) {
  return prisma.$transaction(async (tx) => {
    const { count } = await tx.booking.updateMany({
      where: { id, status: { in: ACTIVE_STATUSES } },
      data: { status: 'cancelled', statusReason: `${ADMIN_CANCEL_PREFIX}${reason}` },
    });
    if (count === 0) {
      const current = await tx.booking.findUnique({ where: { id }, select: { status: true } });
      if (!current) throw notFound('Không tìm thấy đơn đặt phòng');
      throw invalidStatus(current.status);
    }
    await tx.approvalRequest.updateMany({
      where: { type: 'late_cancellation', status: 'pending', payload: { path: '$.bookingId', equals: id } },
      data: { status: 'rejected', decidedBy: admin.id, decisionReason: ADMIN_CANCELLED_DECISION, decidedAt: new Date() },
    });
    return serializeBooking(await tx.booking.findUniqueOrThrow({ where: { id }, include }));
  });
}
