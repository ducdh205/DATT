import { z } from 'zod';
import { dateString } from '../utils/dates';
import { paginationShape } from '../utils/pagination';

const money = z.coerce.number().int().min(0).max(1_000_000_000);

export const createRoomSchema = z.object({
  name: z.string().trim().min(1).max(191),
  roomType: z.string().trim().min(1).max(50),
  capacity: z.coerce.number().int().min(1).max(50),
  pricePerNight: money,
  weekendPrice: money.nullable().optional(),
  areaM2: z.coerce.number().positive().max(10_000).nullable().optional(),
  description: z.string().trim().min(1).max(10_000),
  status: z.enum(['active', 'inactive']).optional(),
  amenityCodes: z.array(z.string()).max(50).optional(),
});

export const stayQuery = z.object({ checkIn: dateString, checkOut: dateString });
export type StayQuery = z.infer<typeof stayQuery>;

export const searchRoomsQuery = z.object({
  province: z.string().trim().min(1).optional(),
  checkIn: dateString.optional(),
  checkOut: dateString.optional(),
  guests: z.coerce.number().int().min(1).max(50).optional(),
  minPrice: z.coerce.number().int().min(0).optional(),
  maxPrice: z.coerce.number().int().min(0).optional(),
  amenities: z
    .string()
    .optional()
    .transform((s) => (s ? s.split(',').map((c) => c.trim()).filter(Boolean) : [])),
  sort: z.enum(['price_asc', 'price_desc']).optional(),
  ...paginationShape,
});

export type SearchRoomsQuery = z.infer<typeof searchRoomsQuery>;

// No homestayId: unknown keys are stripped by zod, so a room can never be moved to another homestay.
export const updateRoomSchema = createRoomSchema.partial();

export type CreateRoomInput = z.infer<typeof createRoomSchema>;
export type UpdateRoomInput = z.infer<typeof updateRoomSchema>;

export const roomImageParams = z.object({
  id: z.coerce.number().int().positive(),
  imageId: z.coerce.number().int().positive(),
});
export const reorderImagesSchema = z.object({ imageIds: z.array(z.number().int().positive()).min(1).max(20) });
