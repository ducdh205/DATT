import type { BookingStatus } from '@prisma/client';
import { todayVN } from './dates';

/** Quá giờ nhận phòng bao nhiêu tiếng mà khách chưa tới thì coi là đến muộn. */
export const LATE_ARRIVAL_HOURS = 4;

export type StayFlags = { lateArrival: boolean; overdueCheckout: boolean };

/** '14:30' → 870 (số phút tính từ 0 giờ). */
function toMinutes(time: string): number {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

/** Số phút tính từ 0 giờ ở Việt Nam (UTC+7). */
function minutesNowVN(now: Date): number {
  const minutesUtc = now.getUTCHours() * 60 + now.getUTCMinutes();
  return (minutesUtc + 7 * 60) % (24 * 60);
}

/** Cảnh báo cho chủ nhà: khách đến muộn, hoặc khách ở quá giờ trả phòng. Chỉ để hiển thị. */
export function stayFlags(
  booking: { status: BookingStatus; checkIn: string; checkOut: string },
  homestay: { checkInTime: string; checkOutTime: string },
  now: Date,
): StayFlags {
  const today = todayVN(now);
  const minutesNow = minutesNowVN(now);
  const isPast = (day: string, minutes: number) => today > day || (today === day && minutesNow >= minutes);

  const lateFrom = toMinutes(homestay.checkInTime) + LATE_ARRIVAL_HOURS * 60;
  const overdueFrom = toMinutes(homestay.checkOutTime);
  return {
    lateArrival: booking.status === 'confirmed' && isPast(booking.checkIn, lateFrom),
    overdueCheckout: booking.status === 'checked_in' && isPast(booking.checkOut, overdueFrom),
  };
}
