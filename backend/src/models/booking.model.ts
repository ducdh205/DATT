import type { BookingStatus, Prisma } from '@prisma/client';
import { toDateString } from '../utils/dates';

/** Các bảng đọc kèm theo một đơn: phòng, ảnh bìa và homestay. */
export const bookingInclude = {
  room: {
    select: {
      id: true,
      name: true,
      homestayId: true,
      capacity: true,
      images: { orderBy: { sortOrder: 'asc' }, take: 1, select: { url: true } },
      homestay: { select: { id: true, name: true, province: true, hostId: true, cancellationPolicy: true } },
    },
  },
} satisfies Prisma.BookingInclude;

export type BookingWithRoom = Prisma.BookingGetPayload<{ include: typeof bookingInclude }>;

/** Khách còn được sửa hoặc hủy đơn. */
export const ACTIVE_STATUSES: BookingStatus[] = ['pending', 'confirmed'];

/** Đơn đang giữ phòng: không ai đặt trùng ngày được. */
export const BLOCKING_STATUSES: BookingStatus[] = ['pending', 'confirmed', 'checked_in'];

/** Khách đã đến ở. */
export const STAYED_STATUSES: BookingStatus[] = ['checked_in', 'completed'];

/** Đơn chủ nhà đã nhận, tính vào doanh thu của chủ nhà. */
export const EARNING_STATUSES: BookingStatus[] = ['confirmed', 'checked_in', 'completed'];

/** Đổi đơn đọc từ MySQL sang dạng trả cho client: ngày là chuỗi, phòng chỉ kèm một ảnh bìa. */
export function serializeBooking({ guestName: _guestName, guestPhone: _guestPhone, ...booking }: BookingWithRoom) {
  const { images, ...room } = booking.room;
  return {
    ...booking,
    room: { ...room, coverImage: images[0]?.url ?? null },
    checkIn: toDateString(booking.checkIn),
    checkOut: toDateString(booking.checkOut),
  };
}

type Account = { id: number; name: string; phone: string | null; email?: string };
type BookingWithGuest = { guest: Account | null; guestName: string | null; guestPhone: string | null };

/** Khách của đơn: tài khoản đã đặt, hoặc tên và số điện thoại chủ nhà nhập cho khách gọi điện (id là null). */
export function guestOf({ guest, guestName, guestPhone }: BookingWithGuest) {
  return guest ?? { id: null, name: guestName ?? 'Khách', email: null, phone: guestPhone };
}

/** Như serializeBooking, kèm khách của đơn. Dùng cho chủ nhà và admin. */
export function serializeWithGuest(booking: BookingWithRoom & BookingWithGuest) {
  return { ...serializeBooking(booking), guest: guestOf(booking) };
}
