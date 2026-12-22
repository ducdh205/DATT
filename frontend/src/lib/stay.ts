import { addDays, nightsBetween, todayVn } from './format'

/**
 * Quy tắc về ngày ở, dùng chung cho mọi trang. Ngày là chuỗi 'YYYY-MM-DD' nên so sánh chuỗi cũng là so sánh ngày.
 * Phải giống backend (utils/pricing.ts và utils/cancellation.ts).
 */
export const MAX_NIGHTS = 30

/** `max` của ô chọn ngày: giữ cho năm chỉ có 4 chữ số khi người dùng gõ tay. */
export const LAST_DATE = '9999-12-31'

const FREE_CANCELLATION_DAYS: Record<string, number> = { flexible: 1, moderate: 5, strict: 14 }

const weekdayOf = (day: string) => new Date(`${day}T00:00:00Z`).getUTCDay() // 0 = Chủ nhật ... 5 = thứ Sáu, 6 = thứ Bảy

/** Ngày chọn sai ở đâu, để báo cho người dùng. null là hợp lệ; chưa chọn ngày nào cũng hợp lệ. */
export function stayProblem(checkIn = '', checkOut = ''): string | null {
  if (!checkIn && !checkOut) return null
  if (!checkIn || !checkOut) return 'Chọn cả ngày nhận và ngày trả phòng.'
  if (checkIn < todayVn()) return 'Ngày nhận phòng đã qua.'
  const nights = nightsBetween(checkIn, checkOut)
  if (!(nights >= 1)) return 'Ngày trả phòng phải sau ngày nhận phòng.' // viết !(>=) để bắt cả NaN khi ngày bị hỏng
  if (nights > MAX_NIGHTS) return `Tối đa ${MAX_NIGHTS} đêm mỗi lần đặt.`
  return null
}

/** Ngày trả phòng nên dùng sau khi đổi ngày nhận: còn hợp lệ thì giữ, không thì lấy ngày hôm sau. */
export function checkOutFor(checkIn: string, checkOut = ''): string {
  if (!checkIn || checkIn < todayVn()) return checkOut // vừa xóa ngày, hoặc đang gõ dở năm
  return checkOut && !stayProblem(checkIn, checkOut) ? checkOut : addDays(checkIn, 1)
}

/** Cuối tuần gần nhất: thứ Sáu đến Chủ nhật. Hôm nay là thứ Bảy thì từ hôm nay đến Chủ nhật. */
export function nextWeekend(today = todayVn()): { checkIn: string; checkOut: string } {
  const weekday = weekdayOf(today)
  if (weekday === 6) return { checkIn: today, checkOut: addDays(today, 1) }
  const friday = addDays(today, 5 - weekday)
  return { checkIn: friday, checkOut: addDays(friday, 2) }
}

/** Số đêm thứ Sáu và thứ Bảy trong kỳ ở (tính theo giá cuối tuần). */
export function weekendNights(checkIn: string, checkOut: string): number {
  let count = 0
  for (let night = checkIn; night < checkOut; night = addDays(night, 1)) {
    if (weekdayOf(night) === 5 || weekdayOf(night) === 6) count++
  }
  return count
}

/**
 * Giá một đêm để in to ở khung đặt phòng, theo những ngày đang chọn. `weekend`: đêm nào cũng là cuối tuần.
 * `varies`: kỳ ở có cả đêm thường lẫn đêm cuối tuần, `amount` là giá thấp hơn.
 */
export function nightRate(room: { pricePerNight: number; weekendPrice?: number | null }, checkIn = '', checkOut = '') {
  const { pricePerNight, weekendPrice } = room
  const weekday = { amount: pricePerNight, varies: false, weekend: false }
  if (!weekendPrice || !checkIn || stayProblem(checkIn, checkOut)) return weekday
  const weekend = weekendNights(checkIn, checkOut)
  if (weekend === 0) return weekday
  if (weekend === nightsBetween(checkIn, checkOut)) return { amount: weekendPrice, varies: false, weekend: true }
  return { amount: Math.min(pricePerNight, weekendPrice), varies: true, weekend: false }
}

/** Ngày cuối cùng được hủy miễn phí. null nếu không biết chính sách. */
export function freeCancelUntil(policy: string | undefined, checkIn: string): string | null {
  const days = FREE_CANCELLATION_DAYS[policy ?? '']
  return days === undefined ? null : addDays(checkIn, -days - 1)
}
