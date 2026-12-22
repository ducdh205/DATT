import type { Prisma, Review } from '@prisma/client';
import { prisma } from '../config/prisma';
import type { AuthUser } from '../models/user.model';
import { HttpError, notFound } from '../utils/http-error';
import { canManage, managedHomestaysWhere } from '../utils/ownership';
import { pageArgs, pageMeta } from '../utils/pagination';
import { isUniqueViolation } from '../utils/prisma-error';
import { shortName } from '../utils/short-name';
import { VISIBLE_REVIEW_WHERE } from '../utils/visibility';
import { syncHomestay } from './notifier.service';
import type { CreateReviewInput, HostReviewsQuery, ListReviewsQuery, UpdateReviewInput } from '../validators/review.validator';

/** Số đánh giá của từng mức sao, ví dụ { 5: 10, 4: 3, 3: 0, 2: 0, 1: 1 }. */
async function countByStar(where: Prisma.ReviewWhereInput): Promise<Record<number, number>> {
  const groups = await prisma.review.groupBy({ by: ['rating'], where, _count: { _all: true } });
  const distribution: Record<number, number> = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
  for (const group of groups) distribution[group.rating] = group._count._all;
  return distribution;
}

// Chỉ khách có tài khoản mới viết được đánh giá, nên đơn có đánh giá thì luôn có `guest`.

/** Đánh giá công khai của một homestay, mới nhất trước. Tên khách được viết tắt, không bao giờ kèm email. */
export async function listHomestayReviews(homestayId: number, query: ListReviewsQuery) {
  const where: Prisma.ReviewWhereInput = { ...VISIBLE_REVIEW_WHERE, booking: { room: { homestayId } } };
  const [reviews, total, distribution] = await Promise.all([
    prisma.review.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      include: { booking: { select: { room: { select: { name: true } }, guest: { select: { name: true } } } } },
      ...pageArgs(query),
    }),
    prisma.review.count({ where }),
    countByStar(where), // tính trên mọi đánh giá, không chỉ trang này
  ]);

  const data = reviews.map((review) => ({
    id: review.id,
    rating: review.rating,
    comment: review.comment,
    createdAt: review.createdAt,
    roomName: review.booking.room.name,
    guestName: shortName(review.booking.guest!.name),
    hostReply: review.hostReply,
  }));
  return { data, meta: { ...pageMeta(query, total), distribution } };
}

const hostReviewInclude = {
  booking: {
    select: {
      code: true,
      guest: { select: { name: true } },
      room: { select: { name: true, homestay: { select: { id: true, name: true, hostId: true } } } },
    },
  },
} satisfies Prisma.ReviewInclude;

type HostReviewRow = Prisma.ReviewGetPayload<{ include: typeof hostReviewInclude }>;

function serializeForHost({ booking, ...review }: HostReviewRow) {
  const { id, name } = booking.room.homestay;
  return {
    id: review.id,
    rating: review.rating,
    comment: review.comment,
    createdAt: review.createdAt,
    hostReply: review.hostReply,
    guestName: booking.guest!.name,
    bookingCode: booking.code,
    roomName: booking.room.name,
    homestay: { id, name },
  };
}

/** Đánh giá của các homestay chủ nhà quản lý, mới nhất trước. Đánh giá bị admin ẩn thì không có ở đây. */
export async function listForHost(user: AuthUser, query: HostReviewsQuery) {
  const where: Prisma.ReviewWhereInput = {
    ...VISIBLE_REVIEW_WHERE,
    rating: query.rating,
    booking: { room: { homestayId: query.homestayId, homestay: managedHomestaysWhere(user) } },
  };
  if (query.unanswered === 'true') where.hostReply = null;

  const [reviews, total] = await Promise.all([
    prisma.review.findMany({ where, include: hostReviewInclude, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], ...pageArgs(query) }),
    prisma.review.count({ where }),
  ]);
  return { data: reviews.map(serializeForHost), meta: pageMeta(query, total) };
}

/** Chủ nhà trả lời một đánh giá. Trả lời lần nữa là sửa câu cũ. */
export async function replyToReview(user: AuthUser, id: number, hostReply: string) {
  const found = await prisma.review.findUnique({ where: { id }, include: hostReviewInclude });
  if (!found || found.hiddenAt || !canManage(user, found.booking.room.homestay)) throw notFound('Không tìm thấy đánh giá');
  const review = await prisma.review.update({ where: { id }, data: { hostReply, hostRepliedAt: new Date() }, include: hostReviewInclude });
  return serializeForHost(review);
}

/** Khách còn sửa được đánh giá khi chủ nhà chưa trả lời (câu trả lời sẽ lạc đề) và admin chưa ẩn. */
const EDITABLE_REVIEW_WHERE = { ...VISIBLE_REVIEW_WHERE, hostReply: null } satisfies Prisma.ReviewWhereInput;

/** Đánh giá theo cách người viết nhìn thấy ở trang "Đơn của tôi". */
function serializeForAuthor(review: Review) {
  const canEdit = review.hiddenAt === null && review.hostReply === null;
  return { id: review.id, rating: review.rating, comment: review.comment, canEdit };
}

/** Đánh giá khách đã viết cho từng đơn: id đơn → đánh giá. */
export async function loadOwnReviews(bookingIds: number[]) {
  const reviews = await prisma.review.findMany({ where: { bookingId: { in: bookingIds } } });
  return new Map(reviews.map((review) => [review.bookingId, serializeForAuthor(review)]));
}

/** Khách sửa đánh giá của mình. */
export async function updateReview(user: AuthUser, id: number, input: UpdateReviewInput) {
  const found = await prisma.review.findUnique({ where: { id }, include: { booking: { include: { room: true } } } });
  if (!found || found.booking.guestId !== user.id) throw notFound('Không tìm thấy đánh giá');
  // Điều kiện nằm trong lệnh ghi: chủ nhà có thể vừa trả lời giữa lúc đọc và lúc ghi.
  const { count } = await prisma.review.updateMany({ where: { id, ...EDITABLE_REVIEW_WHERE }, data: input });
  if (count === 0) throw new HttpError(409, 'REVIEW_LOCKED', 'Chủ nhà đã trả lời hoặc đánh giá đã bị ẩn, bạn không sửa được nữa');
  syncHomestay(found.booking.room.homestayId);
  return serializeForAuthor({ ...found, ...input });
}

/** Khách đánh giá đơn đã hoàn thành của mình, mỗi đơn một lần. */
export async function createReview(user: AuthUser, input: CreateReviewInput) {
  const booking = await prisma.booking.findUnique({ where: { id: input.bookingId }, include: { room: true } });
  if (!booking || booking.guestId !== user.id) throw notFound('Không tìm thấy đơn đặt phòng');
  if (booking.status !== 'completed') {
    throw new HttpError(400, 'BOOKING_NOT_COMPLETED', 'Chỉ đánh giá được đơn đã hoàn thành');
  }
  try {
    const review = await prisma.review.create({ data: { bookingId: booking.id, rating: input.rating, comment: input.comment } });
    syncHomestay(booking.room.homestayId);
    return review;
  } catch (e) {
    if (isUniqueViolation(e)) throw new HttpError(409, 'REVIEW_EXISTS', 'Đơn này đã được đánh giá');
    throw e;
  }
}
