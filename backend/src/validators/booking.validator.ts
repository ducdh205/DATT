import { z } from 'zod';
import { dateString } from '../utils/dates';
import { paginationShape } from '../utils/pagination';
import { phone } from './auth.validator';

export const bookingStatus = z.enum(['pending', 'confirmed', 'checked_in', 'cancelled', 'completed', 'rejected']);

export const createBookingSchema = z.object({
  roomId: z.coerce.number().int().positive(),
  checkIn: dateString,
  checkOut: dateString,
  numGuests: z.coerce.number().int().min(1).max(50),
  note: z.string().trim().max(1000).optional(),
});

/** Chủ nhà nhập đơn cho khách gọi điện. Bỏ trống giá thì tính theo giá phòng. */
export const phoneBookingSchema = createBookingSchema.extend({
  guestName: z.string().trim().min(1).max(100),
  guestPhone: phone.or(z.literal('')).optional(),
  totalPrice: z.coerce.number().int().min(0).max(1_000_000_000).optional(),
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

/** Khi trợ lý AI hủy đơn thay khách, nó gửi kèm mã cuộc trò chuyện để báo lại kết quả duyệt vào đó. */
export const threadIdHeader = z.string().trim().max(128).optional();

export const idOrCodeParams = z.object({
  idOrCode: z.string().regex(/^(\d+|HS[A-Z0-9]{6})$/i, 'Mã đơn không hợp lệ'),
});

export type CreateBookingInput = z.infer<typeof createBookingSchema>;
export type PhoneBookingInput = z.infer<typeof phoneBookingSchema>;
export type UpdateBookingInput = z.infer<typeof updateBookingSchema>;
export type ListBookingsQuery = z.infer<typeof listBookingsQuery>;
