import type { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import type { AuthUser } from '../models/user.model';
import { HttpError, notFound } from '../utils/http-error';
import { pageArgs, pageMeta } from '../utils/pagination';
import { isUniqueViolation } from '../utils/prisma-error';
import { shortName } from '../utils/short-name';
import { VISIBLE_REVIEW_WHERE } from '../utils/visibility';
import type { Notifier } from './notifier.service';
import type { CreateReviewInput } from '../validators/review.validator';

const STARS = ['5', '4', '3', '2', '1'] as const;
export type StarDistribution = Record<(typeof STARS)[number], number>;

/**
 * Public reviews of a homestay, newest first, with the room name and a short guest name (never the
 * email). `meta.distribution` counts every review of the homestay by star, not just this page.
 */
export async function listHomestayReviews(homestayId: number, q: { page: number; limit: number }) {
  const where: Prisma.ReviewWhereInput = { ...VISIBLE_REVIEW_WHERE, booking: { room: { homestayId } } };
  const [rows, total, groups] = await Promise.all([
    prisma.review.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      include: { booking: { select: { room: { select: { name: true } }, guest: { select: { name: true } } } } },
      ...pageArgs(q),
    }),
    prisma.review.count({ where }),
    prisma.review.groupBy({ by: ['rating'], where, _count: { _all: true } }),
  ]);
  const distribution = Object.fromEntries(STARS.map((s) => [s, 0])) as StarDistribution;
  for (const g of groups) {
    const key = String(g.rating) as keyof StarDistribution;
    if (key in distribution) distribution[key] = g._count._all;
  }
  return {
    data: rows.map((r) => ({
      id: r.id,
      rating: r.rating,
      comment: r.comment,
      createdAt: r.createdAt,
      roomName: r.booking.room.name,
      guestName: shortName(r.booking.guest.name),
    })),
    meta: { ...pageMeta(q, total), distribution },
  };
}

/** One review per completed booking, by the guest who made it. The homestay's reviews doc is re-indexed. */
export async function createReview(user: AuthUser, input: CreateReviewInput, notifier: Notifier) {
  const booking = await prisma.booking.findUnique({ where: { id: input.bookingId }, include: { room: true } });
  if (!booking || booking.guestId !== user.id) throw notFound('Không tìm thấy đơn đặt phòng');
  if (booking.status !== 'completed') {
    throw new HttpError(400, 'BOOKING_NOT_COMPLETED', 'Chỉ đánh giá được đơn đã hoàn thành');
  }
  try {
    const review = await prisma.review.create({ data: { bookingId: booking.id, rating: input.rating, comment: input.comment } });
    notifier.syncHomestay(booking.room.homestayId);
    return review;
  } catch (e) {
    if (isUniqueViolation(e)) {
      throw new HttpError(409, 'REVIEW_EXISTS', 'Đơn này đã được đánh giá');
    }
    throw e;
  }
}
