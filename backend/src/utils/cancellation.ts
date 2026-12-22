import type { CancellationPolicy } from '@prisma/client';
import { DAY_MS } from './dates';

/** Phải hủy trước ngày nhận phòng bao nhiêu ngày thì được miễn phí. */
export const FREE_CANCELLATION_DAYS: Record<CancellationPolicy, number> = {
  flexible: 1,
  moderate: 5,
  strict: 14,
};

/** Còn được hủy miễn phí không? Hạn chót tính lùi từ 0 giờ ngày nhận phòng, giờ Việt Nam (+07:00). */
export function isFreeCancellation(policy: CancellationPolicy, checkIn: string, now: Date): boolean {
  const checkInStart = new Date(`${checkIn}T00:00:00+07:00`).getTime();
  const deadline = checkInStart - FREE_CANCELLATION_DAYS[policy] * DAY_MS;
  return now.getTime() <= deadline;
}
