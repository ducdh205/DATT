import type { CancellationPolicy } from '@prisma/client';
import { DAY_MS } from './dates';

/** Days before check-in (00:00 Vietnam time) until which cancellation is free. Shared with policy documents. */
export const FREE_CANCELLATION_DAYS: Record<CancellationPolicy, number> = {
  flexible: 1,
  moderate: 5,
  strict: 14,
};

/** True when `now` is at or before check-in 00:00 (Asia/Ho_Chi_Minh, UTC+7) minus the policy's days. */
export function isFreeCancellation(policy: CancellationPolicy, checkIn: string, now: Date): boolean {
  const checkInStart = new Date(`${checkIn}T00:00:00+07:00`).getTime();
  return now.getTime() <= checkInStart - FREE_CANCELLATION_DAYS[policy] * DAY_MS;
}
