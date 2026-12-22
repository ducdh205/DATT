import { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';

export type RatingSummary = { rating: number | null; reviewCount: number };

/** Phòng hoặc homestay chưa có đánh giá nào. */
export const NO_RATING: RatingSummary = { rating: null, reviewCount: 0 };

/** MySQL trả AVG dạng Decimal và COUNT dạng bigint, nên phải đổi sang number. */
type RatingRow = { id: number; average: unknown; total: unknown };

function toRatingMap(rows: RatingRow[]): Map<number, RatingSummary> {
  const ratings = new Map<number, RatingSummary>();
  for (const row of rows) {
    const rating = Math.round(Number(row.average) * 10) / 10; // làm tròn 1 chữ số: 4.666 → 4.7
    ratings.set(Number(row.id), { rating, reviewCount: Number(row.total) });
  }
  return ratings;
}

// Hai hàm dưới dùng SQL vì đánh giá gắn với đơn, đơn mới gắn với phòng: Prisma không gom nhóm qua nhiều bảng được.

/** Điểm trung bình theo phòng: id phòng → điểm. Phòng chưa có đánh giá thì không có trong Map. */
export async function roomRatings(roomIds: number[]): Promise<Map<number, RatingSummary>> {
  if (roomIds.length === 0) return new Map();
  const rows = await prisma.$queryRaw<RatingRow[]>`
    SELECT b.room_id AS id, AVG(r.rating) AS average, COUNT(*) AS total
    FROM reviews r
    JOIN bookings b ON b.id = r.booking_id
    WHERE r.hidden_at IS NULL AND b.room_id IN (${Prisma.join(roomIds)})
    GROUP BY b.room_id`;
  return toRatingMap(rows);
}

/** Điểm trung bình theo homestay (gộp mọi phòng): id homestay → điểm. */
export async function homestayRatings(homestayIds: number[]): Promise<Map<number, RatingSummary>> {
  if (homestayIds.length === 0) return new Map();
  const rows = await prisma.$queryRaw<RatingRow[]>`
    SELECT rooms.homestay_id AS id, AVG(r.rating) AS average, COUNT(*) AS total
    FROM reviews r
    JOIN bookings b ON b.id = r.booking_id
    JOIN rooms ON rooms.id = b.room_id
    WHERE r.hidden_at IS NULL AND rooms.homestay_id IN (${Prisma.join(homestayIds)})
    GROUP BY rooms.homestay_id`;
  return toRatingMap(rows);
}

export async function homestayRating(homestayId: number): Promise<RatingSummary> {
  const ratings = await homestayRatings([homestayId]);
  return ratings.get(homestayId) ?? NO_RATING;
}
