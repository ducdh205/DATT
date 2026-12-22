import { addDays, nightsBetween, todayVn } from '../../lib/format'
import { stayProblem } from '../../lib/stay'

/**
 * Kỳ ở mà khách đang chọn ở trang chi tiết. Nó nằm trên địa chỉ trang (?checkIn=...&checkOut=...&guests=...)
 * nên tải lại trang, bấm Back hay gửi link cho người khác đều giữ nguyên. `guests` là undefined khi khách chưa chọn.
 */
export type Stay = { checkIn: string; checkOut: string; guests?: number }

const isDate = (text: string | null): text is string => !!text && /^\d{4}-\d{2}-\d{2}$/.test(text) && !Number.isNaN(Date.parse(text))

/** Đọc kỳ ở từ địa chỉ trang. Thiếu hoặc sai ngày thì lấy một đêm, bắt đầu sau hôm nay 7 ngày. */
export function readStay(params: URLSearchParams): Stay {
  const guestsInUrl = Number(params.get('guests'))
  const guests = Number.isInteger(guestsInUrl) && guestsInUrl > 0 ? guestsInUrl : undefined
  const checkIn = params.get('checkIn')
  const checkOut = params.get('checkOut')
  if (isDate(checkIn) && isDate(checkOut)) return { checkIn, checkOut, guests }
  return { checkIn: addDays(todayVn(), 7), checkOut: addDays(todayVn(), 8), guests }
}

export function stayQuery({ checkIn, checkOut, guests }: Stay): string {
  return `?checkIn=${checkIn}&checkOut=${checkOut}${guests ? `&guests=${guests}` : ''}`
}

/** Đổi ngày nhận. Nếu nó vượt qua ngày trả thì dời cả ngày trả, giữ nguyên số đêm. */
export function withCheckIn(stay: Stay, checkIn: string): Stay {
  if (checkIn < stay.checkOut) return { ...stay, checkIn }
  const nights = stayProblem(stay.checkIn, stay.checkOut) ? 1 : nightsBetween(stay.checkIn, stay.checkOut)
  return { ...stay, checkIn, checkOut: addDays(checkIn, nights) }
}
