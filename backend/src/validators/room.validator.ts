import { z } from 'zod';
import { splitCommas } from '../utils/comma-list';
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

export const availabilityQuery = stayQuery.extend({ movingBookingId: z.coerce.number().int().positive().optional() });
export type AvailabilityQuery = z.infer<typeof availabilityQuery>;

export const searchRoomsQuery = z.object({
  q: z.string().trim().min(1).max(100).optional(), // tên phòng hoặc tên homestay
  province: z.string().trim().min(1).optional(),
  checkIn: dateString.optional(),
  checkOut: dateString.optional(),
  guests: z.coerce.number().int().min(1).max(50).optional(),
  minPrice: money.optional(),
  maxPrice: money.optional(),
  amenities: z
    .string()
    .optional()
    .transform((text) => splitCommas(text ?? '')),
  sort: z.enum(['price_asc', 'price_desc']).optional(),
  ...paginationShape,
});

export type SearchRoomsQuery = z.infer<typeof searchRoomsQuery>;

// Không có homestayId: zod tự bỏ trường lạ, nên không ai chuyển được phòng sang homestay khác.
export const updateRoomSchema = createRoomSchema.partial();

export type CreateRoomInput = z.infer<typeof createRoomSchema>;
export type UpdateRoomInput = z.infer<typeof updateRoomSchema>;

/** Những đêm chủ nhà muốn chặn, tính cả đêm đầu và đêm cuối. */
export const blockRoomSchema = z.object({ from: dateString, to: dateString, reason: z.string().trim().max(200).optional() });
export type BlockRoomInput = z.infer<typeof blockRoomSchema>;
export const roomBlockParams = z.object({
  id: z.coerce.number().int().positive(),
  blockId: z.coerce.number().int().positive(),
});

export const roomImageParams = z.object({
  id: z.coerce.number().int().positive(),
  imageId: z.coerce.number().int().positive(),
});
export const reorderImagesSchema = z.object({ imageIds: z.array(z.number().int().positive()).min(1).max(20) });
