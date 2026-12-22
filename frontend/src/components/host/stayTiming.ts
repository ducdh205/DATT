import { nightsBetween } from '../../lib/format'
import type { Booking } from '../../lib/types'

export type Timing = { label: string; tone: 'slate' | 'amber' | 'rose' | 'sky' }

/** How soon an open booking needs the host: "Hôm nay", "Còn 3 ngày", "Trả hôm nay"...; null once it is closed. */
export function stayTiming(b: Pick<Booking, 'status' | 'checkIn' | 'checkOut'>, today: string): Timing | null {
  if (b.status === 'checked_in') {
    if (b.checkOut < today) return { label: 'Quá ngày trả', tone: 'rose' }
    return b.checkOut === today ? { label: 'Trả hôm nay', tone: 'amber' } : null
  }
  if (b.status !== 'pending' && b.status !== 'confirmed') return null
  if (b.checkOut <= today) return { label: 'Quá ngày trả', tone: 'rose' }
  const days = nightsBetween(today, b.checkIn)
  if (days < 0) return { label: 'Chưa đến', tone: 'amber' }
  if (days === 0) return { label: 'Hôm nay', tone: 'sky' }
  if (days === 1) return { label: 'Ngày mai', tone: 'sky' }
  return { label: `Còn ${days} ngày`, tone: 'slate' }
}
