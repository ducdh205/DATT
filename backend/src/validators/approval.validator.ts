import { z } from 'zod';
import { paginationShape } from '../utils/pagination';

export const listApprovalsQuery = z.object({
  status: z.enum(['pending', 'approved', 'rejected']).optional(),
  type: z.enum(['late_cancellation', 'date_change', 'homestay_publish']).optional(),
  ...paginationShape,
});

export const decisionSchema = z.object({ reason: z.string().trim().max(1000).optional() });

export type ListApprovalsQuery = z.infer<typeof listApprovalsQuery>;
