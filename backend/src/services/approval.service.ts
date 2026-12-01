import type { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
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
    prisma.approvalRequest.findMany({ where, orderBy: { createdAt: 'desc' }, ...pageArgs(q) }),
    prisma.approvalRequest.count({ where }),
  ]);
  return { data: items, meta: pageMeta(q, total) };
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
  const decided = await prisma.$transaction(async (tx) => {
    // conditional update: two deciders racing → exactly one wins
    const { count } = await tx.approvalRequest.updateMany({
      where: { id, status: 'pending' },
      data: { status: to, decidedBy: user.id, decidedAt: new Date(), decisionReason: reason ?? null },
    });
    if (count === 0) throw new HttpError(409, 'APPROVAL_DECIDED', 'Yêu cầu này đã được xử lý');

    if (to === 'approved' && ar.type === 'late_cancellation') {
      const p = ar.payload as LateCancellationPayload;
      await tx.booking.updateMany({
        where: { id: p.bookingId, status: { in: ['pending', 'confirmed'] } },
        data: { status: 'cancelled', statusReason: p.reason ?? 'Hủy muộn đã được duyệt' },
      });
    }
    if (to === 'approved' && ar.type === 'homestay_publish' && ar.homestayId) {
      await tx.homestay.update({ where: { id: ar.homestayId }, data: { status: 'published' } });
    }
    return tx.approvalRequest.findUniqueOrThrow({ where: { id } });
  });
  if (to === 'approved' && ar.type === 'homestay_publish' && ar.homestayId) notifier.syncHomestay(ar.homestayId);
  return decided;
}

export const approve = (user: AuthUser, id: number, notifier: Notifier) => decide(user, id, 'approved', undefined, notifier);
export const reject = (user: AuthUser, id: number, reason: string | undefined, notifier: Notifier) =>
  decide(user, id, 'rejected', reason, notifier);
