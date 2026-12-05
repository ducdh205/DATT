import type { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import { HttpError, notFound } from '../utils/http-error';
import { pageArgs, pageMeta } from '../utils/pagination';
import type { ListAdminReviewsQuery } from '../validators/admin.validator';
import type { Notifier } from './notifier.service';

const include = {
  booking: {
    select: {
      guest: { select: { id: true, name: true, email: true } },
      room: { select: { id: true, name: true, homestay: { select: { id: true, name: true } } } },
    },
  },
} satisfies Prisma.ReviewInclude;
type Row = Prisma.ReviewGetPayload<{ include: typeof include }>;

function serialize(r: Row) {
  const { booking, bookingId: _bookingId, ...rest } = r; // eslint-disable-line @typescript-eslint/no-unused-vars
  const { homestay, ...room } = booking.room;
  return { ...rest, guest: booking.guest, homestay, room };
}

export async function listReviews(q: ListAdminReviewsQuery) {
  const where: Prisma.ReviewWhereInput = {
    ...(q.rating ? { rating: q.rating } : {}),
    ...(q.visibility === 'hidden' ? { hiddenAt: { not: null } } : q.visibility === 'visible' ? { hiddenAt: null } : {}),
  };
  const [rows, total] = await Promise.all([
    prisma.review.findMany({ where, include, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], ...pageArgs(q) }),
    prisma.review.count({ where }),
  ]);
  return { data: rows.map(serialize), meta: pageMeta(q, total) };
}

async function setHidden(id: number, reason: string | null, notifier: Notifier) {
  const r = await prisma.review.findUnique({ where: { id } });
  if (!r) throw notFound('Không tìm thấy đánh giá');
  if (reason !== null && r.hiddenAt) throw new HttpError(409, 'INVALID_STATUS', 'Đánh giá đã bị ẩn');
  if (reason === null && !r.hiddenAt) throw new HttpError(409, 'INVALID_STATUS', 'Đánh giá đang hiển thị');
  const updated = await prisma.review.update({
    where: { id },
    data: reason === null ? { hiddenAt: null, hiddenReason: null } : { hiddenAt: new Date(), hiddenReason: reason },
    include,
  });
  notifier.syncHomestay(updated.booking.room.homestay.id);
  return serialize(updated);
}

export const hideReview = (id: number, reason: string, notifier: Notifier) => setHidden(id, reason, notifier);
export const unhideReview = (id: number, notifier: Notifier) => setHidden(id, null, notifier);
