import type { BookingStatus, Prisma } from '@prisma/client';
import { toDateString } from '../utils/dates';

export type { BookingStatus };

export const bookingInclude = {
  room: {
    select: {
      id: true,
      name: true,
      homestayId: true,
      capacity: true,
      homestay: { select: { id: true, name: true, province: true, hostId: true, cancellationPolicy: true } },
    },
  },
} satisfies Prisma.BookingInclude;

export type BookingWithRoom = Prisma.BookingGetPayload<{ include: typeof bookingInclude }>;

/** Statuses that still hold the room (block overlaps, can be edited). */
export const ACTIVE_STATUSES: BookingStatus[] = ['pending', 'confirmed'];

/** API shape of a booking: DATE columns as 'YYYY-MM-DD'. */
export function serializeBooking(b: BookingWithRoom) {
  return { ...b, checkIn: toDateString(b.checkIn), checkOut: toDateString(b.checkOut) };
}
