import type { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import { HttpError, notFound } from '../utils/http-error';
import { pageArgs, pageMeta } from '../utils/pagination';
import type { ListAdminReviewsQuery } from '../validators/admin.validator';
import { syncHomestay } from './notifier.service';

const include = {
  booking: {
    select: {
      guest: { select: { id: true, name: true, email: true } },
      room: { select: { id: true, name: true, homestay: { select: { id: true, name: true } } } },
    },
  },
} satisfies Prisma.ReviewInclude;

type ReviewRow = Prisma.ReviewGetPayload<{ include: typeof include }>;

/** Đưa khách, phòng, homestay ra ngoài cùng để frontend dễ dùng, bỏ phần booking trung gian. */
function serialize(row: ReviewRow) {
  const { booking, bookingId: _bookingId, ...review } = row;
  const { homestay, ...room } = booking.room;
  return { ...review, guest: booking.guest, homestay, room };
}

export async function listReviews(query: ListAdminReviewsQuery) {
  const where: Prisma.ReviewWhereInput = { rating: query.rating };
  if (query.visibility === 'hidden') where.hiddenAt = { not: null };
  if (query.visibility === 'visible') where.hiddenAt = null;

  const [reviews, total] = await Promise.all([
    prisma.review.findMany({ where, include, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], ...pageArgs(query) }),
    prisma.review.count({ where }),
  ]);
  return { data: reviews.map(serialize), meta: pageMeta(query, total) };
}

async function isHidden(id: number): Promise<boolean> {
  const review = await prisma.review.findUnique({ where: { id } });
  if (!review) throw notFound('Không tìm thấy đánh giá');
  return review.hiddenAt !== null;
}

async function saveHidden(id: number, data: { hiddenAt: Date | null; hiddenReason: string | null }) {
  const review = await prisma.review.update({ where: { id }, data, include });
  syncHomestay(review.booking.room.homestay.id);
  return serialize(review);
}

export async function hideReview(id: number, reason: string) {
  if (await isHidden(id)) throw new HttpError(409, 'INVALID_STATUS', 'Đánh giá đã bị ẩn');
  return saveHidden(id, { hiddenAt: new Date(), hiddenReason: reason });
}

export async function unhideReview(id: number) {
  if (!(await isHidden(id))) throw new HttpError(409, 'INVALID_STATUS', 'Đánh giá đang hiển thị');
  return saveHidden(id, { hiddenAt: null, hiddenReason: null });
}
