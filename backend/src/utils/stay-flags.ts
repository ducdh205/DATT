import type { BookingStatus } from '@prisma/client';
import { todayVN } from './dates';

/** Hours after the standard check-in time before a guest who has not arrived counts as late. */
export const LATE_ARRIVAL_HOURS = 4;

export type StayFlags = { lateArrival: boolean; overdueCheckout: boolean };

const minutes = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

/** Minutes since midnight in Vietnam (UTC+7, no DST). */
function minutesVN(now: Date): number {
  return (now.getUTCHours() * 60 + now.getUTCMinutes() + 7 * 60) % (24 * 60);
}

/**
 * Display-only warnings for the host:
 * - lateArrival: confirmed, not checked in, and past check-in day or past checkInTime + 4h on it;
 * - overdueCheckout: checked_in, and past check-out day or past checkOutTime on it.
 */
export function stayFlags(
  b: { status: BookingStatus; checkIn: string; checkOut: string },
  h: { checkInTime: string; checkOutTime: string },
  now: Date,
): StayFlags {
  const today = todayVN(now);
  const nowMin = minutesVN(now);
  const lateArrival =
    b.status === 'confirmed' &&
    (today > b.checkIn || (today === b.checkIn && nowMin >= minutes(h.checkInTime) + LATE_ARRIVAL_HOURS * 60));
  const overdueCheckout =
    b.status === 'checked_in' && (today > b.checkOut || (today === b.checkOut && nowMin >= minutes(h.checkOutTime)));
  return { lateArrival, overdueCheckout };
}
