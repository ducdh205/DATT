import { useQuery } from '@tanstack/react-query'
import { apiFetch } from '../../lib/api'
import { addDays, nightsBetween, todayVn } from '../../lib/format'
import { MAX_NIGHTS, freeCancelUntil } from '../../lib/stay'
import type { Availability, Homestay } from '../../lib/types'

/** What the visitor wants to book. `guests` is undefined until they choose (or the link says). */
export type Stay = { checkIn: string; checkOut: string; guests?: number }

const isDate = (s: string | null): s is string => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s))

/** The stay in the page's address. Missing or broken dates fall back to one night, a week from today. */
export function readStay(params: URLSearchParams): Stay {
  const checkIn = params.get('checkIn')
  const checkOut = params.get('checkOut')
  const guests = Number(params.get('guests'))
  const dates = isDate(checkIn) && isDate(checkOut) ? { checkIn, checkOut } : { checkIn: addDays(todayVn(), 7), checkOut: addDays(todayVn(), 8) }
  return { ...dates, guests: Number.isInteger(guests) && guests > 0 ? guests : undefined }
}

export function stayQuery({ checkIn, checkOut, guests }: Stay): string {
  return `?checkIn=${checkIn}&checkOut=${checkOut}${guests ? `&guests=${guests}` : ''}`
}

/** Moving check-in past check-out moves check-out too, keeping the number of nights (one, if the old dates were wrong). */
export function withCheckIn(stay: Stay, checkIn: string): Stay {
  if (checkIn < stay.checkOut) return { ...stay, checkIn }
  const nights = datesProblem(stay) ? 1 : nightsBetween(stay.checkIn, stay.checkOut)
  return { ...stay, checkIn, checkOut: addDays(checkIn, nights) }
}

/** What is wrong with the dates, checked before asking the server; null when fine. */
export function datesProblem({ checkIn, checkOut }: Stay): string | null {
  if (checkIn < todayVn()) return 'Ngày nhận phòng đã qua.'
  if (checkOut <= checkIn) return 'Ngày trả phòng phải sau ngày nhận phòng.'
  if (nightsBetween(checkIn, checkOut) > MAX_NIGHTS) return `Tối đa ${MAX_NIGHTS} đêm mỗi lần đặt.`
  return null
}

/** Friday and Saturday nights in the stay (they use weekendPrice, like the backend's calcTotalPrice). */
export function weekendNights({ checkIn, checkOut }: Stay): number {
  let count = 0
  for (let d = checkIn; d < checkOut; d = addDays(d, 1)) {
    const day = new Date(`${d}T00:00:00Z`).getUTCDay()
    if (day === 5 || day === 6) count++
  }
  return count
}

/** The last whole day a confirmed booking can be cancelled for free; null when that day is already gone. */
export function lastFreeCancelDay(policy: Homestay['cancellationPolicy'], checkIn: string): string | null {
  const day = freeCancelUntil(policy, checkIn)
  return day && day >= todayVn() ? day : null
}

/** Is the room free for the stay, and for how much? Room cards and the booking box share one cached answer. */
export function useAvailability(roomId: number, stay: Stay) {
  const { checkIn, checkOut } = stay
  return useQuery({
    queryKey: ['availability', roomId, checkIn, checkOut],
    queryFn: () => apiFetch<Availability>(`/rooms/${roomId}/availability?checkIn=${checkIn}&checkOut=${checkOut}`),
    enabled: !datesProblem(stay),
  })
}
