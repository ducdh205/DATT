import { z } from 'zod';
import { dateString } from '../utils/dates';

const homestayId = z.coerce.number().int().positive();

export const overviewQuery = z.object({ date: dateString.optional(), homestayId: homestayId.optional() });
export type OverviewQuery = z.infer<typeof overviewQuery>;

export const calendarQuery = z.object({
  from: dateString.optional(),
  days: z.coerce.number().int().min(1).max(31).default(14),
  homestayId: homestayId.optional(),
});
export type CalendarQuery = z.infer<typeof calendarQuery>;

export const hostRoomsQuery = z.object({
  q: z.string().trim().max(100).optional(),
  homestayId: homestayId.optional(),
  status: z.enum(['active', 'inactive']).optional(),
  roomType: z.string().trim().max(50).optional(),
  sort: z.enum(['name', 'price', 'capacity', 'createdAt']).default('name'),
  order: z.enum(['asc', 'desc']).default('asc'),
});
export type HostRoomsQuery = z.infer<typeof hostRoomsQuery>;
