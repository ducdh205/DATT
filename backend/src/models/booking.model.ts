import type { BookingStatus, Prisma } from '@prisma/client';
import { toDateString } from '../utils/dates';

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

/** Statuses the guest may still edit or cancel. */
export const ACTIVE_STATUSES: BookingStatus[] = ['pending', 'confirmed'];

/** Statuses that hold the room: they block overlapping bookings and room/homestay deletion. */
export const BLOCKING_STATUSES: BookingStatus[] = ['pending', 'confirmed', 'checked_in'];

/** Statuses whose price counts as revenue (host and admin stats). */
export const EARNING_STATUSES: BookingStatus[] = ['confirmed', 'checked_in', 'completed'];

/** API shape of a booking: DATE columns as 'YYYY-MM-DD'. */
export function serializeBooking(b: BookingWithRoom) {
  const { images, ...room } = b.room;
  return { ...b, room: { ...room, coverImage: images[0]?.url ?? null }, checkIn: toDateString(b.checkIn), checkOut: toDateString(b.checkOut) };
}
