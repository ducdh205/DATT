import type { ApprovalRequest, Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import { ACTIVE_STATUSES } from '../models/booking.model';
import type { LateCancellationPayload } from '../models/approval.model';
import type { AuthUser } from '../models/user.model';
import { forbidden, HttpError, notFound } from '../utils/http-error';
import { pageArgs, pageMeta } from '../utils/pagination';
import type { Notifier } from './notifier.service';
import type { ListApprovalsQuery } from '../validators/approval.validator';

export async function listApprovals(user: AuthUser, q: ListApprovalsQuery) {
  const where: Prisma.ApprovalRequestWhereInput = {
    ...(user.role === 'admin' ? {} : { homestay: { hostId: user.id } }),
    ...(q.status ? { status: q.status } : {}),
    ...(q.type ? { type: q.type } : {}),
  };
  const [items, total] = await Promise.all([
    prisma.approvalRequest.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: { requester: { select: { id: true, name: true } }, homestay: { select: { id: true, name: true } } },
      ...pageArgs(q),
    }),
    prisma.approvalRequest.count({ where }),
  ]);
  // late_cancellation payloads reference a booking: attach its code and dates for display
  const bookingIdOf = (a: ApprovalRequest) =>
    a.type === 'late_cancellation' ? (a.payload as LateCancellationPayload).bookingId : undefined;
  const bookingIds = items.map(bookingIdOf).filter((id): id is number => typeof id === 'number');
  const bookings = bookingIds.length
    ? await prisma.booking.findMany({
        where: { id: { in: bookingIds } },
        select: { id: true, code: true, checkIn: true, checkOut: true, status: true, room: { select: { id: true, name: true } } },
      })
    : [];
  const byId = new Map(bookings.map((b) => [b.id, b]));
  const data = items.map((a) => {
    const bookingId = bookingIdOf(a);
    return { ...a, booking: bookingId === undefined ? null : (byId.get(bookingId) ?? null) };
  });
  return { data, meta: pageMeta(q, total) };
}

/**
 * late_cancellation: the homestay's host or an admin decides.
 * homestay_publish: admins only (a host must not publish their own listing).
 */
async function loadForDecision(user: AuthUser, id: number) {
  const ar = await prisma.approvalRequest.findUnique({ where: { id }, include: { homestay: true } });
  if (!ar) throw notFound('Không tìm thấy yêu cầu duyệt');
  const isAdmin = user.role === 'admin';
  const isOwnerHost = user.role === 'host' && ar.homestay?.hostId === user.id;
  if (ar.type === 'homestay_publish' ? !isAdmin : !(isAdmin || isOwnerHost)) throw forbidden();
  return ar;
}

async function decide(user: AuthUser, id: number, to: 'approved' | 'rejected', reason: string | undefined, notifier: Notifier) {
  const ar = await loadForDecision(user, id);
  const publishedHomestayId = to === 'approved' && ar.type === 'homestay_publish' ? ar.homestayId : null;
  const decided = await prisma.$transaction(async (tx) => {
    // conditional update: two deciders racing → exactly one wins
    const { count } = await tx.approvalRequest.updateMany({
      where: { id, status: 'pending' },
      data: { status: to, decidedBy: user.id, decidedAt: new Date(), decisionReason: reason ?? null },
    });
    if (count === 0) throw new HttpError(409, 'APPROVAL_DECIDED', 'Yêu cầu này đã được xử lý');

    if (to === 'approved' && ar.type === 'late_cancellation') {
      const p = ar.payload as LateCancellationPayload;
      const cancelled = await tx.booking.updateMany({
        where: { id: p.bookingId, status: { in: ACTIVE_STATUSES } },
        data: { status: 'cancelled', statusReason: p.reason ?? 'Hủy muộn đã được duyệt' },
      });
      // e.g. the guest has checked in meanwhile: nothing to cancel, keep the request pending (the host can reject it)
      if (cancelled.count === 0) {
        const b = await tx.booking.findUnique({ where: { id: p.bookingId }, select: { status: true } });
        throw new HttpError(409, 'INVALID_STATUS', `Không thể hủy: đơn đang ở trạng thái ${b?.status ?? 'không tồn tại'}`);
      }
    }
    if (publishedHomestayId) {
      await tx.homestay.update({ where: { id: publishedHomestayId }, data: { status: 'published' } });
    }
    return tx.approvalRequest.findUniqueOrThrow({ where: { id } });
  });
  if (publishedHomestayId) notifier.syncHomestay(publishedHomestayId);
  return decided;
}

export const approve = (user: AuthUser, id: number, notifier: Notifier) => decide(user, id, 'approved', undefined, notifier);
export const reject = (user: AuthUser, id: number, reason: string | undefined, notifier: Notifier) =>
  decide(user, id, 'rejected', reason, notifier);
