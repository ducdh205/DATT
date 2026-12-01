import { z } from 'zod';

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

// No homestayId: unknown keys are stripped by zod, so a room can never be moved to another homestay.
export const updateRoomSchema = createRoomSchema.partial();

export type CreateRoomInput = z.infer<typeof createRoomSchema>;
export type UpdateRoomInput = z.infer<typeof updateRoomSchema>;
