import type { ApprovalType, Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import { type DateChange, type DateChangePayload, type LateCancellationPayload, toDateChange } from '../models/approval.model';
import { HttpError } from '../utils/http-error';

/** Yêu cầu của khách về một đơn đã xác nhận (hủy muộn, đổi ngày), đang chờ chủ nhà trả lời. */

const BOOKING_REQUEST_TYPES: ApprovalType[] = ['late_cancellation', 'date_change'];

const waitingWhere = (bookingId: number) =>
  ({
    type: { in: BOOKING_REQUEST_TYPES },
    status: 'pending',
    payload: { path: '$.bookingId', equals: bookingId },
  }) satisfies Prisma.ApprovalRequestWhereInput;

/** Mỗi đơn chỉ có một yêu cầu cùng loại được chờ. Phải gọi khi đang khóa đơn hoặc khóa phòng. */
export async function assertNoWaitingRequest(
  tx: Prisma.TransactionClient,
  bookingId: number,
  type: ApprovalType,
  message: string,
) {
  const waiting = await tx.approvalRequest.count({ where: { ...waitingWhere(bookingId), type } });
  if (waiting > 0) throw new HttpError(409, 'APPROVAL_PENDING', message);
}

export async function hasWaitingRequest(tx: Prisma.TransactionClient, bookingId: number): Promise<boolean> {
  return (await tx.approvalRequest.count({ where: waitingWhere(bookingId) })) > 0;
}

/** Đóng mọi yêu cầu đang chờ của đơn. Gọi khi đơn không còn "đã xác nhận", nếu không yêu cầu sẽ chờ mãi. */
export async function closeWaitingRequests(
  tx: Prisma.TransactionClient,
  bookingId: number,
  decidedBy: number,
  decisionReason: string,
) {
  // Đọc id trước rồi mới update: hầu hết đơn không có yêu cầu nào, khỏi phải khóa bảng yêu cầu.
  const requests = await tx.approvalRequest.findMany({ where: waitingWhere(bookingId), select: { id: true } });
  if (requests.length === 0) return;
  await tx.approvalRequest.updateMany({
    where: { id: { in: requests.map((request) => request.id) }, status: 'pending' },
    data: { status: 'rejected', decidedBy, decisionReason, decidedAt: new Date() },
  });
}

export type RefusedRequest = { type: ApprovalType; reason: string | null };

/**
 * Trả về hàm tra cứu: id đơn → lần chủ nhà từ chối yêu cầu gần nhất của khách. Chỉ xét yêu cầu mới nhất của mỗi đơn:
 * khách đã gửi yêu cầu khác thì câu trả lời cũ không còn ý nghĩa.
 */
export async function loadRefusedRequests(guestId: number) {
  const requests = await prisma.approvalRequest.findMany({
    where: { requestedBy: guestId, type: { in: BOOKING_REQUEST_TYPES } },
    orderBy: { id: 'asc' },
  });
  const latest = new Map(requests.map((request) => [(request.payload as { bookingId: number }).bookingId, request]));

  return (bookingId: number): RefusedRequest | null => {
    const request = latest.get(bookingId);
    // decidedBy là chính khách: khách tự rút lại, không phải bị từ chối.
    if (request?.status !== 'rejected' || request.decidedBy === guestId) return null;
    return { type: request.type, reason: request.decisionReason };
  };
}

export type WaitingRequests = {
  /** Khách đã xin hủy muộn. */
  cancelRequested: boolean;
  /** Ngày mới khách muốn đổi sang; null nếu khách không xin đổi. */
  dateChangeRequest: DateChange | null;
};

/** Trả về hàm tra cứu: id đơn → các yêu cầu đang chờ của đơn đó. `where` giới hạn theo khách hoặc theo chủ nhà. */
export async function loadWaitingRequests(where: Prisma.ApprovalRequestWhereInput) {
  const requests = await prisma.approvalRequest.findMany({
    where: { ...where, type: { in: BOOKING_REQUEST_TYPES }, status: 'pending' },
    select: { type: true, payload: true },
  });

  const cancelledIds = new Set<number>();
  const dateChanges = new Map<number, DateChange>();
  for (const request of requests) {
    if (request.type === 'date_change') {
      const payload = request.payload as DateChangePayload;
      dateChanges.set(payload.bookingId, toDateChange(payload));
    } else {
      cancelledIds.add((request.payload as LateCancellationPayload).bookingId);
    }
  }

  return (bookingId: number): WaitingRequests => ({
    cancelRequested: cancelledIds.has(bookingId),
    dateChangeRequest: dateChanges.get(bookingId) ?? null,
  });
}
