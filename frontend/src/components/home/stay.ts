import { addDays, nightsBetween, todayVn } from '../../lib/format'
import { MAX_NIGHTS } from '../../lib/stay'

/** `max` for the date fields: keeps a typed year to 4 digits (a longer one is not a date JavaScript can read). */
export const LAST_DATE = '9999-12-31'

/** Why the search API would reject these dates, as a message; null when they are fine (no dates at all is fine too). */
export function stayProblem(checkIn = '', checkOut = ''): string | null {
  if (!checkIn && !checkOut) return null
  if (!checkIn || !checkOut) return 'Chọn cả ngày nhận và ngày trả phòng.'
  if (checkIn < todayVn()) return 'Ngày nhận phòng đã qua.'
  const nights = nightsBetween(checkIn, checkOut)
  if (!(nights >= 1)) return 'Ngày trả phòng phải sau ngày nhận phòng.'
  if (nights > MAX_NIGHTS) return `Tối đa ${MAX_NIGHTS} đêm mỗi lần đặt.`
  return null
}

/** The check-out to use after picking a check-in: kept when it still makes a valid stay, otherwise the next day. */
export function checkOutFor(checkIn: string, checkOut = ''): string {
  if (!checkIn || checkIn < todayVn()) return checkOut // cleared, or a year still being typed
  return checkOut && !stayProblem(checkIn, checkOut) ? checkOut : addDays(checkIn, 1)
}

/** The next Friday to Sunday; on a Saturday, tonight until Sunday. */
export function nextWeekend(today = todayVn()): { checkIn: string; checkOut: string } {
  const day = new Date(`${today}T00:00:00Z`).getUTCDay()
  if (day === 6) return { checkIn: today, checkOut: addDays(today, 1) }
  const friday = addDays(today, 5 - day)
  return { checkIn: friday, checkOut: addDays(friday, 2) }
}
