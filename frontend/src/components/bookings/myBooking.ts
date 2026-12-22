import { nightsBetween, todayVn } from '../../lib/format'
import { freeCancelUntil } from '../../lib/stay'
import type { Booking } from '../../lib/types'

export type OwnReview = { id: number; rating: number; comment: string; canEdit: boolean }

/** Một đơn ở trang "Đơn của tôi". GET /bookings/mine trả thêm vài trường so với Booking thường. */
export type MyBooking = Omit<Booking, 'room'> & {
  /** Đánh giá khách đã viết. canEdit: chủ nhà chưa trả lời nên còn sửa được. */
  review?: OwnReview | null
  /** Người để liên hệ, chỉ có sau khi chủ nhà xác nhận đơn. */
  host?: { name: string; phone: string | null } | null
  /** Homestay bị ẩn hoặc chủ nhà bị khóa: đơn vẫn còn, nhưng khách nên hỏi lại và được hủy ngay. */
  homestayPaused?: boolean
  room?: NonNullable<Booking['room']> & {
    capacity?: number
    homestay?: NonNullable<Booking['room']>['homestay'] & {
      cancellationPolicy?: string
      address?: string
      district?: string | null
      checkInTime?: string
      checkOutTime?: string
    }
  }
}

export type BookingTab = 'upcoming' | 'done' | 'cancelled'

/** Đơn nằm ở tab nào. Đã qua ngày trả phòng thì coi như xong, dù chủ nhà chưa bấm trả phòng. */
export function tabOf(booking: MyBooking, today = todayVn()): BookingTab {
  if (booking.status === 'cancelled' || booking.status === 'rejected') return 'cancelled'
  if (booking.status === 'completed' || booking.checkOut < today) return 'done'
  return 'upcoming'
}

/** "Còn 5 ngày", "Ngày mai", "Hôm nay". Đang ở thì nói còn mấy đêm. */
export function countdown(booking: MyBooking, today = todayVn()): string {
  if (booking.status === 'checked_in' || booking.checkIn < today) {
    const nightsLeft = nightsBetween(today, booking.checkOut)
    return nightsLeft <= 0 ? 'Trả phòng hôm nay' : `Còn ${nightsLeft} đêm`
  }
  const days = nightsBetween(today, booking.checkIn)
  if (days === 0) return 'Hôm nay'
  if (days === 1) return 'Ngày mai'
  return `Còn ${days} ngày`
}

/** Ngày cuối cùng được hủy miễn phí đơn này. null nếu không biết chính sách. */
export function lastFreeCancelDay(booking: MyBooking): string | null {
  return freeCancelUntil(booking.room?.homestay?.cancellationPolicy, booking.checkIn)
}

/** Hủy lúc này có phải chờ chủ nhà duyệt không: đơn đã xác nhận và đã qua hạn hủy miễn phí. */
export function isLateCancel(booking: MyBooking, today = todayVn()): boolean {
  if (booking.homestayPaused) return false
  const lastDay = lastFreeCancelDay(booking)
  return booking.status === 'confirmed' && lastDay !== null && today > lastDay
}

const OTHER_CANCELLERS = ['Chủ nhà hủy', 'Admin hủy', 'Quá hạn', 'Hủy muộn đã được duyệt'] // đầu câu lý do do backend ghi
const NO_SHOW_REASON = 'Khách không đến'

/** Ai đã hủy đơn và vì sao, viết cho khách đọc. null nếu đơn không bị hủy. */
export function cancelNote({ status, statusReason }: MyBooking): string | null {
  const withReason = (who: string) => (statusReason ? `${who}: ${statusReason}` : who)
  if (status === 'rejected') return withReason('Chủ nhà từ chối')
  if (status !== 'cancelled') return null
  if (statusReason === NO_SHOW_REASON) return 'Chủ nhà báo bạn không đến'
  if (statusReason && OTHER_CANCELLERS.some((start) => statusReason.startsWith(start))) return statusReason
  return withReason('Bạn đã hủy')
}

const WEEKDAYS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7']

/** '2026-12-22' → 'T3' */
export const weekday = (day: string) => WEEKDAYS[new Date(`${day}T00:00:00Z`).getUTCDay()]
