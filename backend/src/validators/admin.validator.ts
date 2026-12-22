import { z } from 'zod';
import { dateString } from '../utils/dates';
import { paginationShape } from '../utils/pagination';

/** Admin khóa, ẩn hoặc hủy thì bắt buộc ghi lý do. */
export const requiredReasonSchema = z.object({ reason: z.string().trim().min(1).max(500) });

export const listUsersQuery = z.object({
  q: z.string().trim().max(100).optional(),
  role: z.enum(['guest', 'host', 'admin']).optional(),
  status: z.enum(['active', 'locked']).optional(),
  resetRequested: z.enum(['true', 'false']).optional(), // người đã bấm "Quên mật khẩu"
  ...paginationShape,
});

export type ListUsersQuery = z.infer<typeof listUsersQuery>;

export const ADMIN_HOMESTAY_STATES = ['published', 'pending_review', 'rejected', 'admin_hidden', 'deleted'] as const;
export type AdminHomestayState = (typeof ADMIN_HOMESTAY_STATES)[number];

export const listAdminHomestaysQuery = z.object({
  q: z.string().trim().max(100).optional(),
  state: z.enum(ADMIN_HOMESTAY_STATES).optional(),
  province: z.string().trim().max(100).optional(),
  ...paginationShape,
});

export type ListAdminHomestaysQuery = z.infer<typeof listAdminHomestaysQuery>;

export const listAdminBookingsQuery = z.object({
  q: z.string().trim().max(100).optional(),
  status: z.enum(['pending', 'confirmed', 'checked_in', 'cancelled', 'completed', 'rejected']).optional(),
  from: dateString.optional(),
  to: dateString.optional(),
  lockedHost: z.enum(['true', 'false']).optional(),
  ...paginationShape,
});

export type ListAdminBookingsQuery = z.infer<typeof listAdminBookingsQuery>;

export const listAdminReviewsQuery = z.object({
  rating: z.coerce.number().int().min(1).max(5).optional(),
  visibility: z.enum(['visible', 'hidden']).optional(),
  ...paginationShape,
});

export type ListAdminReviewsQuery = z.infer<typeof listAdminReviewsQuery>;
