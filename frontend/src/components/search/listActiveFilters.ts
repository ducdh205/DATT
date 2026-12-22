import type { RoomFilters } from '../../lib/filters'
import { formatDayMonth } from '../../lib/format'
import { priceLabel } from '../SearchFilters'

/** Tên hiện cho người dùng, và thay đổi cần làm để bỏ bộ lọc đó. */
export type ActiveFilter = { label: string; clear: Partial<RoomFilters> }

/** Không kể tiện ích, vì nút tiện ích bấm lại là tắt. */
export function listActiveFilters(filters: RoomFilters): ActiveFilter[] {
  const { province, checkIn, checkOut, guests, minPrice, maxPrice } = filters
  const active: ActiveFilter[] = []
  if (province) active.push({ label: province, clear: { province: undefined } })
  if (checkIn && checkOut) {
    active.push({ label: `${formatDayMonth(checkIn)} – ${formatDayMonth(checkOut)}`, clear: { checkIn: undefined, checkOut: undefined } })
  }
  if (guests) active.push({ label: `${guests} khách`, clear: { guests: undefined } })
  if (minPrice || maxPrice) active.push({ label: priceLabel(filters), clear: { minPrice: undefined, maxPrice: undefined } })
  return active
}
