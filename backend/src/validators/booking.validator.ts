import { z } from 'zod';
import { dateString } from '../utils/dates';
import { paginationShape } from '../utils/pagination';

export const bookingStatus = z.enum(['pending', 'confirmed', 'checked_in', 'cancelled', 'completed', 'rejected']);

export const createBookingSchema = z.object({
  roomId: z.coerce.number().int().positive(),
  checkIn: dateString,
  checkOut: dateString,
  numGuests: z.coerce.number().int().min(1).max(50),
  note: z.string().trim().max(1000).optional(),
});

export const updateBookingSchema = z
  .object({
    checkIn: dateString,
    checkOut: dateString,
    numGuests: z.coerce.number().int().min(1).max(50),
    note: z.string().trim().max(1000).nullable(),
  })
  .partial();

export const listBookingsQuery = z.object({ status: bookingStatus.optional(), ...paginationShape });

export const reasonSchema = z.object({ reason: z.string().trim().max(1000).optional() });

/** ai-service sends the chat thread when cancelling on the user's behalf (links the approval to the chat). */
export const threadIdHeader = z.string().trim().max(128).optional();

export const idOrCodeParams = z.object({
  idOrCode: z.string().regex(/^(\d+|HS[A-Z0-9]{6})$/i, 'Mã đơn không hợp lệ'),
});

export type CreateBookingInput = z.infer<typeof createBookingSchema>;
export type UpdateBookingInput = z.infer<typeof updateBookingSchema>;
export type ListBookingsQuery = z.infer<typeof listBookingsQuery>;
