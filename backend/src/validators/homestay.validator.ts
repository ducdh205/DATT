import { z } from 'zod';
import { paginationShape } from '../utils/pagination';

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Giờ phải có dạng HH:mm');

export const createHomestaySchema = z.object({
  name: z.string().trim().min(1).max(255),
  province: z.string().trim().min(1).max(100),
  district: z.string().trim().max(100).nullable().optional(),
  address: z.string().trim().min(1).max(512),
  description: z.string().trim().min(1).max(20_000),
  houseRules: z.string().trim().min(1).max(20_000),
  cancellationPolicy: z.enum(['flexible', 'moderate', 'strict']),
  checkInTime: time.optional(),
  checkOutTime: time.optional(),
  lat: z.coerce.number().min(-90).max(90).nullable().optional(),
  lng: z.coerce.number().min(-180).max(180).nullable().optional(),
});

// Không có hostId và status: zod tự bỏ trường lạ, nên client không tự đổi được chủ nhà hay trạng thái.
export const updateHomestaySchema = createHomestaySchema.partial();

export const listHomestaysQuery = z.object({
  province: z.string().trim().min(1).optional(),
  q: z.string().trim().min(1).max(100).optional(),
  ...paginationShape,
});

export type CreateHomestayInput = z.infer<typeof createHomestaySchema>;
export type UpdateHomestayInput = z.infer<typeof updateHomestaySchema>;
export type ListHomestaysQuery = z.infer<typeof listHomestaysQuery>;
