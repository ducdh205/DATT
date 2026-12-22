import { addDays } from './format'

/** Booking rules shared by the pages; keep them equal to the backend (utils/pricing, utils/cancellation). */
export const MAX_NIGHTS = 30

const FREE_CANCELLATION_DAYS: Record<string, number> = { flexible: 1, moderate: 5, strict: 14 }

/** Last whole day a confirmed booking can be cancelled for free; null when the policy is unknown. */
export function freeCancelUntil(policy: string | undefined, checkIn: string): string | null {
  const days = FREE_CANCELLATION_DAYS[policy ?? '']
  return days === undefined ? null : addDays(checkIn, -days - 1)
}
