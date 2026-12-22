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
export function serializeBooking(booking: BookingWithRoom) {
  const { images, ...room } = booking.room;
  return {
    ...booking,
    room: { ...room, coverImage: images[0]?.url ?? null },
    checkIn: toDateString(booking.checkIn),
    checkOut: toDateString(booking.checkOut),
  };
}
