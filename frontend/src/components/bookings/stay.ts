import { nightsBetween, todayVn } from '../../lib/format'
import { freeCancelUntil } from '../../lib/stay'
import type { Booking } from '../../lib/types'

/** GET /bookings/mine adds what only the guest's own page needs. */
export type MyBooking = Omit<Booking, 'room'> & {
  reviewRating?: number | null
  /** A late cancel is waiting for the host's answer. */
  cancelRequested?: boolean
  /** Who to call; only once the host has confirmed. */
  host?: { name: string; phone: string | null } | null
  room?: NonNullable<Booking['room']> & {
    capacity?: number
    homestay?: NonNullable<Booking['room']>['homestay'] & { cancellationPolicy?: string }
  }
}

export type BookingTab = 'upcoming' | 'done' | 'cancelled'

/** Which tab a booking belongs to. A stay whose check-out day has passed is over, even if the host never closed it. */
export function tabOf(b: MyBooking, today = todayVn()): BookingTab {
  if (b.status === 'cancelled' || b.status === 'rejected') return 'cancelled'
  if (b.status === 'completed') return 'done'
  return b.checkOut < today ? 'done' : 'upcoming'
}

/** How far away the trip is, in words: "Còn 5 ngày", "Ngày mai", "Hôm nay"; for a stay in progress, when it ends. */
export function countdown(b: MyBooking, today = todayVn()): string {
  if (b.status === 'checked_in' || b.checkIn < today) {
    const left = nightsBetween(today, b.checkOut)
    return left <= 0 ? 'Trả phòng hôm nay' : `Còn ${left} đêm`
  }
  const days = nightsBetween(today, b.checkIn)
  if (days === 0) return 'Hôm nay'
  return days === 1 ? 'Ngày mai' : `Còn ${days} ngày`
}

/** Last whole day a confirmed booking can be cancelled for free; null when the policy is unknown. */
export function lastFreeCancelDay(b: MyBooking): string | null {
  return freeCancelUntil(b.room?.homestay?.cancellationPolicy, b.checkIn)
}

/** True when cancelling now needs the host's approval: confirmed, and past the free days. */
export function isLateCancel(b: MyBooking, today = todayVn()): boolean {
  const last = lastFreeCancelDay(b)
  return b.status === 'confirmed' && last !== null && today > last
}

const WEEKDAYS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7']

/** 'YYYY-MM-DD' → 'T4'. */
export const weekday = (iso: string) => WEEKDAYS[new Date(`${iso}T00:00:00Z`).getUTCDay()]
