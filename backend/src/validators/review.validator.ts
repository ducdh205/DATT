import { z } from 'zod';
import { dateOnly, dateString } from '../utils/dates';
import { paginationShape } from '../utils/pagination';
import { nightsBetween } from '../utils/pricing';

export const createReviewSchema = z.object({
  bookingId: z.coerce.number().int().positive(),
  rating: z.coerce.number().int().min(1).max(5),
  comment: z.string().trim().min(1).max(2000),
});

/** Trang chi tiết hiện 6 đánh giá mỗi trang. */
export const listReviewsQuery = z.object({ ...paginationShape, limit: paginationShape.limit.removeDefault().default(6) });

const MAX_STATS_DAYS = 366;

/** Phần khung, dùng cho tài liệu OpenAPI. hostStatsQuery bên dưới thêm bước kiểm tra khoảng ngày. */
export const hostStatsRange = z.object({ from: dateString, to: dateString });

export const hostStatsQuery = hostStatsRange
  .refine(({ from, to }) => dateOnly(to) >= dateOnly(from), { message: 'to phải không trước from', path: ['to'] })
  .refine(({ from, to }) => nightsBetween(from, to) < MAX_STATS_DAYS, {
    message: `Khoảng thời gian tối đa ${MAX_STATS_DAYS} ngày`,
    path: ['to'],
  });

export type CreateReviewInput = z.infer<typeof createReviewSchema>;
export type HostStatsQuery = z.infer<typeof hostStatsQuery>;
export type ListReviewsQuery = z.infer<typeof listReviewsQuery>;
