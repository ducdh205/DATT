import { apiFetch } from '../../lib/api'
import type { Booking } from '../../lib/types'

const API_PAGE_SIZE = 50 // API trả tối đa 50 đơn mỗi lần

const fetchPage = (page: number) => apiFetch<Booking[]>(`/host/bookings?limit=${API_PAGE_SIZE}&page=${page}`)

/** Tải mọi đơn của chủ nhà, để số đếm, tìm kiếm và sắp xếp tính trên tất cả các đơn. */
export async function fetchAllBookings(): Promise<Booking[]> {
  const first = await fetchPage(1)
  const pageCount = Math.ceil((first.meta?.total ?? 0) / API_PAGE_SIZE)
  const otherPages = []
  for (let page = 2; page <= pageCount; page++) otherPages.push(fetchPage(page))
  const bookings = [first, ...(await Promise.all(otherPages))].flatMap((response) => response.data)
  // Có đơn mới trong lúc tải thì một đơn có thể nằm ở hai trang: Map giữ mỗi id một lần.
  return [...new Map(bookings.map((booking) => [booking.id, booking])).values()]
}

/** Chữ thường, bỏ dấu tiếng Việt: gõ "duc" vẫn tìm ra "Đức". */
const withoutAccents = (text: string) =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')

/** Bộ lọc của trang Đơn đặt. Để trống là không lọc theo mục đó; from, to là khoảng ngày nhận phòng. */
export type BookingFilter = { text: string; homestayId: string; from: string; to: string }

/** Mã đơn, tên khách, số điện thoại, tên phòng hoặc tên homestay có chứa `wanted`. */
function matchesText(booking: Booking, wanted: string): boolean {
  const fields = [booking.code, booking.guest?.name, booking.guest?.phone, booking.room?.name, booking.room?.homestay?.name]
  return fields.some((field) => field && withoutAccents(field).includes(wanted))
}

export function filterBookings(bookings: Booking[], { text, homestayId, from, to }: BookingFilter): Booking[] {
  const wanted = withoutAccents(text.trim())
  return bookings.filter((booking) => {
    if (homestayId && String(booking.room?.homestay?.id) !== homestayId) return false
    if (from && booking.checkIn < from) return false
    if (to && booking.checkIn > to) return false
    return matchesText(booking, wanted)
  })
}
