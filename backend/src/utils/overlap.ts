import type { Prisma } from '@prisma/client';

/**
 * Bookings that block the stay [checkIn, checkOut): active (pending/confirmed) and
 * a.checkIn < checkOut && a.checkOut > checkIn. A check-out on the new check-in day does not overlap.
 */
export function overlapWhere(checkIn: Date, checkOut: Date) {
  return {
    status: { in: ['pending', 'confirmed'] },
    checkIn: { lt: checkOut },
    checkOut: { gt: checkIn },
  } satisfies Prisma.BookingWhereInput;
}
