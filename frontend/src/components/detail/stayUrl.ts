import { addDays, nightsBetween } from '../../lib/format'
import { stayProblem } from '../../lib/stay'

/**
 * Kỳ ở mà khách đang chọn ở trang chi tiết. Nó nằm trên địa chỉ trang (?checkIn=...&checkOut=...&guests=...)
 * nên tải lại trang, bấm Back hay gửi link cho người khác đều giữ nguyên.
 * Khách chưa chọn thì ngày là chuỗi rỗng và `guests` là undefined: không tự điền, vì bấm một lần là đặt thật.
 */
export type Stay = { checkIn: string; checkOut: string; guests?: number }

const isDate = (text: string | null): text is string => !!text && /^\d{4}-\d{2}-\d{2}$/.test(text) && !Number.isNaN(Date.parse(text))

/** Đọc kỳ ở từ địa chỉ trang. Ngày sai thì coi như chưa chọn. */
export function readStay(params: URLSearchParams): Stay {
  const guestsInUrl = Number(params.get('guests'))
  const guests = Number.isInteger(guestsInUrl) && guestsInUrl > 0 ? guestsInUrl : undefined
  const checkIn = params.get('checkIn')
  const checkOut = params.get('checkOut')
  return { checkIn: isDate(checkIn) ? checkIn : '', checkOut: isDate(checkOut) ? checkOut : '', guests }
}

export function stayQuery({ checkIn, checkOut, guests }: Stay): string {
  const params = new URLSearchParams()
  if (checkIn) params.set('checkIn', checkIn)
  if (checkOut) params.set('checkOut', checkOut)
  if (guests) params.set('guests', String(guests))
  return `?${params}`
}

/** Đổi ngày nhận. Chưa có ngày trả thì lấy một đêm; vượt qua ngày trả thì dời cả ngày trả, giữ nguyên số đêm. */
export function withCheckIn(stay: Stay, checkIn: string): Stay {
  if (checkIn < stay.checkOut) return { ...stay, checkIn }
  const hadStay = stay.checkIn && stay.checkOut && !stayProblem(stay.checkIn, stay.checkOut)
  const nights = hadStay ? nightsBetween(stay.checkIn, stay.checkOut) : 1
  return { ...stay, checkIn, checkOut: addDays(checkIn, nights) }
}
