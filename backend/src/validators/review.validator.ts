import { z } from 'zod';
import { dateOnly, dateString } from '../utils/dates';
import { paginationShape } from '../utils/pagination';
import { nightsBetween } from '../utils/pricing';

/** Khách sửa đánh giá: gửi lại cả số sao lẫn nhận xét. */
export const updateReviewSchema = z.object({
  rating: z.coerce.number().int().min(1).max(5),
  comment: z.string().trim().min(1).max(2000),
});

export const createReviewSchema = updateReviewSchema.extend({ bookingId: z.coerce.number().int().positive() });

/** Trang chi tiết hiện 6 đánh giá mỗi trang. */
export const listReviewsQuery = z.object({ ...paginationShape, limit: paginationShape.limit.removeDefault().default(6) });

/** Chủ nhà xem đánh giá của mình. unanswered=true: chỉ những đánh giá chưa trả lời. */
export const hostReviewsQuery = z.object({
  rating: z.coerce.number().int().min(1).max(5).optional(),
  homestayId: z.coerce.number().int().positive().optional(),
  unanswered: z.enum(['true', 'false']).optional(),
  ...paginationShape,
});

export const replySchema = z.object({ reply: z.string().trim().min(1).max(1000) });

const MAX_STATS_DAYS = 366;

/** Phần khung, dùng cho tài liệu OpenAPI. hostStatsQuery bên dưới thêm bước kiểm tra khoảng ngày. */
export const hostStatsRange = z.object({ from: dateString, to: dateString, homestayId: z.coerce.number().int().positive().optional() });

export const hostStatsQuery = hostStatsRange
  .refine(({ from, to }) => dateOnly(to) >= dateOnly(from), { message: 'to phải không trước from', path: ['to'] })
  .refine(({ from, to }) => nightsBetween(from, to) < MAX_STATS_DAYS, {
    message: `Khoảng thời gian tối đa ${MAX_STATS_DAYS} ngày`,
    path: ['to'],
  });

export type CreateReviewInput = z.infer<typeof createReviewSchema>;
export type UpdateReviewInput = z.infer<typeof updateReviewSchema>;
export type HostStatsQuery = z.infer<typeof hostStatsQuery>;
export type HostReviewsQuery = z.infer<typeof hostReviewsQuery>;
export type ListReviewsQuery = z.infer<typeof listReviewsQuery>;
