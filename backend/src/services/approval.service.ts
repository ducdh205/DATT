import type { ApprovalRequest, Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import type { LateCancellationPayload } from '../models/approval.model';
import { ACTIVE_STATUSES } from '../models/booking.model';
import type { AuthUser } from '../models/user.model';
import { forbidden, HttpError, notFound } from '../utils/http-error';
import { pageArgs, pageMeta } from '../utils/pagination';
import type { ListApprovalsQuery } from '../validators/approval.validator';
import { syncHomestay } from './notifier.service';

/** Id đơn mà yêu cầu hủy muộn nhắc tới; các loại yêu cầu khác không gắn với đơn nào. */
function bookingIdOf(request: ApprovalRequest): number | null {
  if (request.type !== 'late_cancellation') return null;
  return (request.payload as LateCancellationPayload).bookingId;
}

/** Các đơn được nhắc tới trong danh sách yêu cầu, tra theo id. */
async function loadBookings(requests: ApprovalRequest[]) {
  const ids = requests.map(bookingIdOf).filter((id) => id !== null);
  const bookings = await prisma.booking.findMany({
    where: { id: { in: ids } },
    select: {
      id: true,
      code: true,
      checkIn: true,
      checkOut: true,
      status: true,
      room: { select: { id: true, name: true } },
    },
  });
  return new Map(bookings.map((booking) => [booking.id, booking]));
}

/** Admin thấy mọi yêu cầu, chủ nhà chỉ thấy yêu cầu thuộc homestay của mình. */
export async function listApprovals(user: AuthUser, query: ListApprovalsQuery) {
  const where: Prisma.ApprovalRequestWhereInput = { status: query.status, type: query.type };
  if (user.role !== 'admin') where.homestay = { hostId: user.id };

  const [requests, total] = await Promise.all([
    prisma.approvalRequest.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: { requester: { select: { id: true, name: true } }, homestay: { select: { id: true, name: true } } },
      ...pageArgs(query),
    }),
    prisma.approvalRequest.count({ where }),
  ]);

  const bookings = await loadBookings(requests);
  const data = requests.map((request) => {
    const bookingId = bookingIdOf(request);
    const booking = bookingId === null ? null : (bookings.get(bookingId) ?? null);
    return { ...request, booking };
  });
  return { data, meta: pageMeta(query, total) };
}

/** Hủy muộn: chủ nhà hoặc admin duyệt. Đăng homestay: chỉ admin, vì chủ nhà không được tự duyệt cho mình. */
async function loadForDecision(user: AuthUser, id: number) {
  const request = await prisma.approvalRequest.findUnique({ where: { id }, include: { homestay: true } });
  if (!request) throw notFound('Không tìm thấy yêu cầu duyệt');
  if (user.role === 'admin') return request;

  const isOwner = user.role === 'host' && request.homestay?.hostId === user.id;
  if (request.type === 'homestay_publish' || !isOwner) throw forbidden();
  return request;
}

type Decision = { status: 'approved' | 'rejected'; decidedBy: number; decisionReason: string | null };

/** Chỉ đổi khi yêu cầu còn 'pending', nên hai người cùng bấm một lúc thì chỉ người đầu tiên thành công. */
async function saveDecision(tx: Prisma.TransactionClient, id: number, decision: Decision) {
  const { count } = await tx.approvalRequest.updateMany({
    where: { id, status: 'pending' },
    data: { ...decision, decidedAt: new Date() },
  });
  if (count === 0) throw new HttpError(409, 'APPROVAL_DECIDED', 'Yêu cầu này đã được xử lý');
}

/** Hủy đơn theo yêu cầu đã duyệt. Khách đã nhận phòng thì báo lỗi, và yêu cầu vẫn ở trạng thái chờ. */
async function cancelRequestedBooking(tx: Prisma.TransactionClient, payload: LateCancellationPayload) {
  const { count } = await tx.booking.updateMany({
    where: { id: payload.bookingId, status: { in: ACTIVE_STATUSES } },
    data: { status: 'cancelled', statusReason: payload.reason ?? 'Hủy muộn đã được duyệt' },
  });
  if (count > 0) return;

  const booking = await tx.booking.findUnique({ where: { id: payload.bookingId }, select: { status: true } });
  const status = booking?.status ?? 'không tồn tại';
  throw new HttpError(409, 'INVALID_STATUS', `Không thể hủy: đơn đang ở trạng thái ${status}`);
}

export async function approve(user: AuthUser, id: number) {
  const request = await loadForDecision(user, id);
  // Chạy trong một transaction: nếu hủy đơn bị lỗi thì quyết định duyệt cũng không được lưu.
  const decided = await prisma.$transaction(async (tx) => {
    await saveDecision(tx, id, { status: 'approved', decidedBy: user.id, decisionReason: null });
    if (request.type === 'late_cancellation') {
      await cancelRequestedBooking(tx, request.payload as LateCancellationPayload);
    }
    if (request.type === 'homestay_publish' && request.homestayId) {
      await tx.homestay.update({ where: { id: request.homestayId }, data: { status: 'published' } });
    }
    return tx.approvalRequest.findUniqueOrThrow({ where: { id } });
  });

  if (request.type === 'homestay_publish' && request.homestayId) syncHomestay(request.homestayId);
  return decided;
}

export async function reject(user: AuthUser, id: number, reason: string | undefined) {
  await loadForDecision(user, id);
  return prisma.$transaction(async (tx) => {
    await saveDecision(tx, id, { status: 'rejected', decidedBy: user.id, decisionReason: reason ?? null });
    return tx.approvalRequest.findUniqueOrThrow({ where: { id } });
  });
}
