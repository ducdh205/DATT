import type { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import type { AuthUser } from '../models/user.model';
import { HttpError, notFound } from '../utils/http-error';
import { pageArgs, pageMeta } from '../utils/pagination';
import { isUniqueViolation } from '../utils/prisma-error';
import { shortName } from '../utils/short-name';
import { VISIBLE_REVIEW_WHERE } from '../utils/visibility';
import { syncHomestay } from './notifier.service';
import type { CreateReviewInput, ListReviewsQuery } from '../validators/review.validator';

/** Số đánh giá của từng mức sao, ví dụ { 5: 10, 4: 3, 3: 0, 2: 0, 1: 1 }. */
async function countByStar(where: Prisma.ReviewWhereInput): Promise<Record<number, number>> {
  const groups = await prisma.review.groupBy({ by: ['rating'], where, _count: { _all: true } });
  const distribution: Record<number, number> = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
  for (const group of groups) distribution[group.rating] = group._count._all;
  return distribution;
}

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
    guestName: shortName(review.booking.guest.name),
  }));
  return { data, meta: { ...pageMeta(query, total), distribution } };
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
