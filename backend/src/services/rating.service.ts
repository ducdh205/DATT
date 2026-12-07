import { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';

export type RatingSummary = { rating: number | null; reviewCount: number };

export const NO_RATING: RatingSummary = { rating: null, reviewCount: 0 };

const round1 = (n: number) => Math.round(n * 10) / 10;

/** MySQL returns AVG as Decimal and COUNT as bigint. */
const toSummary = (r: { avg: unknown; cnt: unknown }): RatingSummary => ({ rating: round1(Number(r.avg)), reviewCount: Number(r.cnt) });

/** Average rating (1 decimal) and review count per room. Rooms without reviews are absent from the map. */
export async function roomRatings(roomIds: number[]): Promise<Map<number, RatingSummary>> {
  if (roomIds.length === 0) return new Map();
  // Reviews belong to bookings, bookings to rooms.
  const rows = await prisma.$queryRaw<{ roomId: number; avg: unknown; cnt: unknown }[]>`
    SELECT b.room_id AS roomId, AVG(r.rating) AS avg, COUNT(*) AS cnt
    FROM reviews r JOIN bookings b ON b.id = r.booking_id
    WHERE r.hidden_at IS NULL AND b.room_id IN (${Prisma.join(roomIds)})
    GROUP BY b.room_id`;
  return new Map(rows.map((r) => [Number(r.roomId), toSummary(r)]));
}

/** Like homestayRating for many homestays in one query. Homestays without reviews are absent from the map. */
export async function homestayRatings(homestayIds: number[]): Promise<Map<number, RatingSummary>> {
  if (homestayIds.length === 0) return new Map();
  const rows = await prisma.$queryRaw<{ homestayId: number; avg: unknown; cnt: unknown }[]>`
    SELECT m.homestay_id AS homestayId, AVG(r.rating) AS avg, COUNT(*) AS cnt
    FROM reviews r JOIN bookings b ON b.id = r.booking_id JOIN rooms m ON m.id = b.room_id
    WHERE r.hidden_at IS NULL AND m.homestay_id IN (${Prisma.join(homestayIds)})
    GROUP BY m.homestay_id`;
  return new Map(rows.map((r) => [Number(r.homestayId), toSummary(r)]));
}

/** Average rating (1 decimal) and review count over every room of a homestay. */
export async function homestayRating(homestayId: number): Promise<RatingSummary> {
  const [row] = await prisma.$queryRaw<{ avg: unknown; cnt: unknown }[]>`
    SELECT AVG(r.rating) AS avg, COUNT(*) AS cnt
    FROM reviews r JOIN bookings b ON b.id = r.booking_id JOIN rooms m ON m.id = b.room_id
    WHERE r.hidden_at IS NULL AND m.homestay_id = ${homestayId}`;
  const count = Number(row?.cnt ?? 0);
  return count === 0 ? NO_RATING : { rating: round1(Number(row.avg)), reviewCount: count };
}
