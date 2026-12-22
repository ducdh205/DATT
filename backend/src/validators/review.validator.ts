import { z } from 'zod';
import { dateOnly, dateString } from '../utils/dates';
import { paginationShape } from '../utils/pagination';
import { nightsBetween } from '../utils/pricing';

export const createReviewSchema = z.object({
  bookingId: z.coerce.number().int().positive(),
  rating: z.coerce.number().int().min(1).max(5),
  comment: z.string().trim().min(1).max(2000),
});

/** GET /homestays/:id/reviews — 6 cards per page, like the detail page shows them. */
export const listReviewsQuery = z.object({ ...paginationShape, limit: paginationShape.limit.removeDefault().default(6) });

const MAX_STATS_DAYS = 366;

/** The plain object (for the OpenAPI docs); hostStatsQuery adds the range checks. */
export const hostStatsRange = z.object({ from: dateString, to: dateString });

export const hostStatsQuery = hostStatsRange
  .refine((q) => dateOnly(q.to) >= dateOnly(q.from), { message: 'to phải không trước from', path: ['to'] })
  .refine((q) => nightsBetween(q.from, q.to) < MAX_STATS_DAYS, {
    message: `Khoảng thời gian tối đa ${MAX_STATS_DAYS} ngày`,
    path: ['to'],
  });

export type CreateReviewInput = z.infer<typeof createReviewSchema>;
export type HostStatsQuery = z.infer<typeof hostStatsQuery>;
export type ListReviewsQuery = z.infer<typeof listReviewsQuery>;
