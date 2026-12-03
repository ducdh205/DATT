import { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import type { AuthUser } from '../models/user.model';
import { HttpError, notFound } from '../utils/http-error';
import type { Notifier } from './notifier.service';
import type { CreateReviewInput } from '../validators/review.validator';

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
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
      throw new HttpError(409, 'REVIEW_EXISTS', 'Đơn này đã được đánh giá');
    }
    throw e;
  }
}
