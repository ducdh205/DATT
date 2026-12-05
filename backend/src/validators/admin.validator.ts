import { z } from 'zod';
import { paginationShape } from '../utils/pagination';

/** Every strong admin action (lock, hide, cancel) must say why. */
export const requiredReasonSchema = z.object({ reason: z.string().trim().min(1).max(500) });

export const listUsersQuery = z.object({
  q: z.string().trim().max(100).optional(),
  role: z.enum(['guest', 'host', 'admin']).optional(),
  status: z.enum(['active', 'locked']).optional(),
  ...paginationShape,
});

export type ListUsersQuery = z.infer<typeof listUsersQuery>;
