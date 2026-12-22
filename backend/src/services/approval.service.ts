import type { ApprovalRequest, Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import type { DateChangePayload, LateCancellationPayload } from '../models/approval.model';
import { ACTIVE_STATUSES } from '../models/booking.model';
import type { AuthUser } from '../models/user.model';
import { bookingNotFound, invalidStatus } from '../utils/booking-errors';
import { dateOnly, todayVN } from '../utils/dates';
import { withRoomLock } from '../utils/db-lock';
import { forbidden, HttpError, notFound } from '../utils/http-error';
import { pageArgs, pageMeta } from '../utils/pagination';
import { assertValidStay } from '../utils/pricing';
import type { ListApprovalsQuery } from '../validators/approval.validator';
import { assertRoomFree } from './booking.service';
import { closeWaitingRequests } from './booking-request.service';
import { syncHomestay } from './notifier.service';

/** Id đơn mà yêu cầu hủy muộn hoặc đổi ngày nhắc tới; yêu cầu đăng homestay không gắn với đơn nào. */
function bookingIdOf(request: ApprovalRequest): number | null {
  if (request.type === 'homestay_publish') return null;
  return (request.payload as LateCancellationPayload | DateChangePayload).bookingId;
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
      numGuests: true,
      totalPrice: true,
      room: { select: { id: true, name: true } },
    },
  });
  return new Map(bookings.map((booking) => [booking.id, booking]));
}

const reviewSelect = {
  id: true,
  name: true,
  province: true,
  district: true,
  address: true,
  description: true,
  houseRules: true,
  cancellationPolicy: true,
  status: true,
  rooms: {
    where: { deletedAt: null },
    orderBy: { id: 'asc' },
    select: {
      id: true,
      name: true,
      capacity: true,
      pricePerNight: true,
      images: { orderBy: { sortOrder: 'asc' }, take: 1, select: { url: true } },
    },
  },
} satisfies Prisma.HomestaySelect;

/** Các homestay đang xin đăng, đủ thông tin để admin xem trước khi duyệt, tra theo id. */
async function loadHomestaysToReview(requests: ApprovalRequest[]) {
  const ids = requests
    .filter((request) => request.type === 'homestay_publish')
    .map((request) => request.homestayId)
    .filter((id) => id !== null);
  const homestays = await prisma.homestay.findMany({ where: { id: { in: ids } }, select: reviewSelect });
  return new Map(
    homestays.map((homestay) => {
      const rooms = homestay.rooms.map(({ images, ...room }) => ({ ...room, coverImage: images[0]?.url ?? null }));
      return [homestay.id, { ...homestay, rooms }];
    }),
  );
}

/** Admin thấy mọi yêu cầu, chủ nhà chỉ thấy yêu cầu thuộc homestay của mình. */
export async function listApprovals(user: AuthUser, query: ListApprovalsQuery) {
  const where: Prisma.ApprovalRequestWhereInput = { status: query.status, type: query.type };
  if (user.role !== 'admin') where.homestay = { hostId: user.id };

  const [requests, total] = await Promise.all([
    prisma.approvalRequest.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: { requester: { select: { id: true, name: true, phone: true } }, homestay: { select: { id: true, name: true } } },
      ...pageArgs(query),
    }),
    prisma.approvalRequest.count({ where }),
  ]);

  const [bookings, homestaysToReview] = await Promise.all([loadBookings(requests), loadHomestaysToReview(requests)]);
  const data = requests.map((request) => {
    const bookingId = bookingIdOf(request);
    const booking = bookingId === null ? null : (bookings.get(bookingId) ?? null);
    const homestay = homestaysToReview.get(request.homestayId ?? 0) ?? request.homestay;
    return { ...request, booking, homestay };
  });
  return { data, meta: pageMeta(query, total) };
}

/** Hủy muộn, đổi ngày: chủ nhà hoặc admin duyệt. Đăng homestay: chỉ admin, vì chủ nhà không được tự duyệt cho mình. */
async function loadForDecision(user: AuthUser, id: number) {
  const request = await prisma.approvalRequest.findUnique({ where: { id }, include: { homestay: true } });
  if (!request) throw notFound('Không tìm thấy yêu cầu duyệt');

  const isOwner = user.role === 'host' && request.homestay?.hostId === user.id;
  const mayDecide = user.role === 'admin' || (isOwner && request.type !== 'homestay_publish');
  if (!mayDecide) throw forbidden();
  if (request.status !== 'pending') throw alreadyDecided();
  return request;
}

const alreadyDecided = () => new HttpError(409, 'APPROVAL_DECIDED', 'Yêu cầu này đã được xử lý');

type Decision = { status: 'approved' | 'rejected'; decidedBy: number; decisionReason: string | null };

/** Chỉ đổi khi yêu cầu còn 'pending', nên hai người cùng bấm một lúc thì chỉ người đầu tiên thành công. */
async function saveDecision(tx: Prisma.TransactionClient, id: number, decision: Decision) {
  const { count } = await tx.approvalRequest.updateMany({
    where: { id, status: 'pending' },
    data: { ...decision, decidedAt: new Date() },
  });
  if (count === 0) throw alreadyDecided();
}

/** Hủy đơn theo yêu cầu đã duyệt. Khách đã nhận phòng thì báo lỗi, và yêu cầu vẫn ở trạng thái chờ. */
async function cancelRequestedBooking(tx: Prisma.TransactionClient, payload: LateCancellationPayload) {
  const { count } = await tx.booking.updateMany({
    where: { id: payload.bookingId, status: { in: ACTIVE_STATUSES } },
    data: { status: 'cancelled', statusReason: payload.reason ?? 'Hủy muộn đã được duyệt' },
  });
  if (count > 0) return;

  const booking = await tx.booking.findUnique({ where: { id: payload.bookingId }, select: { status: true } });
  throw booking ? invalidStatus(booking.status) : bookingNotFound();
}

/** Đổi đơn sang ngày mới. Phòng có thể đã bị người khác đặt trong lúc chờ duyệt nên phải kiểm tra lại. */
async function moveRequestedBooking(tx: Prisma.TransactionClient, payload: DateChangePayload) {
  const { bookingId, checkIn, checkOut, numGuests, totalPrice, note } = payload;
  assertValidStay(checkIn, checkOut, todayVN());
  const { count } = await tx.booking.updateMany({
    where: { id: bookingId, status: 'confirmed' },
    data: { checkIn: dateOnly(checkIn), checkOut: dateOnly(checkOut), numGuests, totalPrice, note },
  });
  const booking = await tx.booking.findUnique({ where: { id: bookingId } });
  if (!booking) throw bookingNotFound();
  if (count === 0) throw invalidStatus(booking.status);
  await assertRoomFree(tx, booking.roomId, booking.checkIn, booking.checkOut, bookingId);
}

/** Chỉ đổi homestay còn đang chờ duyệt: chủ nhà có thể đã xóa nó trong lúc chờ. */
async function decideHomestay(tx: Prisma.TransactionClient, id: number | null, status: 'published' | 'rejected') {
  if (id === null) return;
  await tx.homestay.updateMany({ where: { id, status: 'pending_review' }, data: { status } });
}

export async function approve(user: AuthUser, id: number) {
  const request = await loadForDecision(user, id);
  // Đổi đơn trước, lưu quyết định sau, trong cùng một transaction: đổi đơn bị lỗi thì yêu cầu vẫn chờ.
  const approveRequest = async (tx: Prisma.TransactionClient) => {
    if (request.type === 'late_cancellation') await cancelRequestedBooking(tx, request.payload as LateCancellationPayload);
    if (request.type === 'date_change') await moveRequestedBooking(tx, request.payload as DateChangePayload);
    if (request.type === 'homestay_publish') await decideHomestay(tx, request.homestayId, 'published');
    await saveDecision(tx, id, { status: 'approved', decidedBy: user.id, decisionReason: null });
    if (request.type === 'late_cancellation') {
      const { bookingId } = request.payload as LateCancellationPayload;
      await closeWaitingRequests(tx, bookingId, user.id, 'Đơn đã được hủy');
    }
    return tx.approvalRequest.findUniqueOrThrow({ where: { id } });
  };

  if (request.type === 'date_change') return withRoomLock(await roomIdOf(request), approveRequest);
  const decided = await prisma.$transaction(approveRequest);
  if (request.type === 'homestay_publish' && request.homestayId) syncHomestay(request.homestayId);
  return decided;
}

async function roomIdOf(request: ApprovalRequest): Promise<number> {
  const { bookingId } = request.payload as DateChangePayload;
  const booking = await prisma.booking.findUnique({ where: { id: bookingId }, select: { roomId: true } });
  if (!booking) throw bookingNotFound();
  return booking.roomId;
}

export async function reject(user: AuthUser, id: number, reason: string | undefined) {
  const request = await loadForDecision(user, id);
  const isPublish = request.type === 'homestay_publish';
  // Không có lý do thì chủ nhà không biết phải sửa gì để gửi duyệt lại.
  if (isPublish && !reason) throw new HttpError(400, 'REASON_REQUIRED', 'Cần ghi lý do từ chối để chủ nhà biết cần sửa gì');
  return prisma.$transaction(async (tx) => {
    if (isPublish) await decideHomestay(tx, request.homestayId, 'rejected');
    await saveDecision(tx, id, { status: 'rejected', decidedBy: user.id, decisionReason: reason ?? null });
    return tx.approvalRequest.findUniqueOrThrow({ where: { id } });
  });
}
