import { addDays } from '../../lib/format'
import type { AdminBooking, BookingStatus } from '../../lib/types'

const CANCELLABLE: BookingStatus[] = ['pending', 'confirmed']

/** Admin chỉ hủy được đơn mà khách chưa đến ở. */
export const canCancel = (booking: AdminBooking) => CANCELLABLE.includes(booking.status)

export const NO_FILTERS = { q: '', status: '', stage: '', dateBy: '', from: '', to: '', homestayId: '', lockedHost: '' }

/** Giai đoạn của đơn, gộp nhiều trạng thái. Nằm chung ô chọn với trạng thái. */
export const STAGES = { upcoming: 'Khách chưa đến', stayed: 'Khách đã đến ở' }

/** Nút lọc nhanh cho việc hằng ngày. Bấm một nút là thay toàn bộ bộ lọc đang có. */
export const quickFilters = (today: string) => [
  { label: 'Nhận phòng hôm nay', set: { ...NO_FILTERS, from: today, to: today } },
  { label: '7 ngày tới', set: { ...NO_FILTERS, from: today, to: addDays(today, 6) } },
  { label: 'Đặt hôm nay', set: { ...NO_FILTERS, dateBy: 'createdAt', from: today, to: today } },
  { label: 'Chờ xác nhận', set: { ...NO_FILTERS, status: 'pending' } },
  { label: 'Đang ở', set: { ...NO_FILTERS, status: 'checked_in' } },
  { label: 'Quá ngày chưa chốt', set: { ...NO_FILTERS, status: 'confirmed', to: addDays(today, -1) } },
  { label: 'Chủ nhà bị khóa', set: { ...NO_FILTERS, lockedHost: 'true' } },
]

/** "Hôm nay" hoặc "Ngày mai" cạnh ngày nhận phòng sắp tới. null nếu còn xa hoặc đơn đã xong. */
export function soonLabel(booking: AdminBooking, today: string): string | null {
  if (!canCancel(booking)) return null
  if (booking.checkIn === today) return 'Hôm nay'
  if (booking.checkIn === addDays(today, 1)) return 'Ngày mai'
  return null
}
