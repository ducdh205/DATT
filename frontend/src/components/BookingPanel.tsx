import { useMutation, useQuery } from '@tanstack/react-query'
import { Check, CircleCheck, Clock, ShieldCheck, Star } from 'lucide-react'
import { useState, type FormEvent, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { ApiError, apiFetch, errorMessage } from '../lib/api'
import { POLICY_LABELS, addDays, formatDate, formatRating, formatVnd, nightsBetween, reviewedRating, todayVn } from '../lib/format'
import type { Availability, Booking, Homestay, Room } from '../lib/types'
import { Alert, Button, Textarea } from './ui'

const OVERLAP_MESSAGE = 'Phòng đã có người đặt trong khoảng ngày này'
/** Same limit as the backend (utils/pricing MAX_NIGHTS). */
const MAX_NIGHTS = 30

/** What is wrong with the chosen dates / guests, checked before asking the server; null when fine. */
function stayProblem(checkIn: string, checkOut: string, guests: number, capacity: number): string | null {
  if (checkIn < todayVn()) return 'Ngày nhận phòng đã qua.'
  if (checkOut <= checkIn) return 'Ngày trả phòng phải sau ngày nhận phòng.'
  if (nightsBetween(checkIn, checkOut) > MAX_NIGHTS) return `Tối đa ${MAX_NIGHTS} đêm mỗi lần đặt.`
  if (!(guests >= 1 && guests <= capacity)) return `Phòng này tối đa ${capacity} khách.`
  return null
}

/** Friday and Saturday nights in the stay (they use weekendPrice, like the backend's calcTotalPrice). */
function weekendNights(checkIn: string, checkOut: string): number {
  let count = 0
  for (let d = checkIn; d < checkOut; d = addDays(d, 1)) {
    const day = new Date(`${d}T00:00:00Z`).getUTCDay()
    if (day === 5 || day === 6) count++
  }
  return count
}

function bookingErrorText(error: Error | null): string | null {
  if (!error) return null
  if (error instanceof ApiError && error.code === 'BOOKING_OVERLAP') return OVERLAP_MESSAGE
  return errorMessage(error)
}

/** One line under the dates: input problem, "checking...", server error, sold out, or available. */
function AvailabilityNote({ problem, checking, error, result }: { problem: string | null; checking: boolean; error: unknown; result?: Availability }) {
  if (problem) return <span className="text-rose-700">{problem}</span>
  if (checking) return <span className="text-muted">Đang kiểm tra phòng trống...</span>
  if (error) return <span className="text-rose-700">{errorMessage(error)}</span>
  if (!result) return null
  if (!result.available) return <span className="text-rose-700">{OVERLAP_MESSAGE}.</span>
  return (
    <span className="flex items-center gap-1 font-medium text-navy-700">
      <Check aria-hidden className="size-4" strokeWidth={1.8} />
      Còn phòng những ngày này
    </span>
  )
}

function Slot({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <label className={`block px-3 py-2 ${className ?? ''}`}>
      <span className="block text-[11px] font-semibold uppercase tracking-wide text-faint">{label}</span>
      {children}
    </label>
  )
}

const field = 'w-full bg-transparent text-sm font-medium text-ink focus:outline-none'

function Pill({ icon: Icon, children }: { icon: typeof Clock; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-mist-100 px-3 py-1 text-xs font-medium text-navy-700">
      <Icon aria-hidden className="size-3.5" strokeWidth={1.8} />
      {children}
    </span>
  )
}

/**
 * The detail page's booking box. Anyone can pick dates and see availability, the total and the policies;
 * only a logged-in guest can send the booking. A visitor gets a login link that keeps the chosen dates.
 */
export default function BookingPanel({
  room,
  homestay,
  initialCheckIn,
  initialCheckOut,
  initialGuests,
  onDatesChange,
}: {
  room: Room
  homestay: Homestay
  initialCheckIn?: string
  initialCheckOut?: string
  initialGuests?: number
  /** Told about every date / guest change, so the page can keep them when another room is picked. */
  onDatesChange?: (checkIn: string, checkOut: string, guests: number) => void
}) {
  const { user } = useAuth()
  const [checkIn, setCheckIn] = useState(initialCheckIn ?? addDays(todayVn(), 7))
  const [checkOut, setCheckOut] = useState(initialCheckOut ?? addDays(todayVn(), 8))
  const [guests, setGuests] = useState(Math.min(initialGuests ?? 2, room.capacity))
  const [note, setNote] = useState('')
  const [noteOpen, setNoteOpen] = useState(false)
  const problem = stayProblem(checkIn, checkOut, guests, room.capacity)
  const validDates = checkOut > checkIn && checkIn >= todayVn() && nightsBetween(checkIn, checkOut) <= MAX_NIGHTS
  const isGuest = user?.role === 'guest'

  const availability = useQuery({
    queryKey: ['availability', room.id, checkIn, checkOut],
    queryFn: () => apiFetch<Availability>(`/rooms/${room.id}/availability?checkIn=${checkIn}&checkOut=${checkOut}`),
    enabled: validDates,
  })

  const book = useMutation({
    mutationFn: () =>
      apiFetch<Booking>('/bookings', {
        method: 'POST',
        json: {
          roomId: room.id,
          checkIn,
          checkOut,
          numGuests: guests,
          ...(note ? { note } : {}),
        },
      }),
  })

  function changeStay(nextCheckIn: string, nextCheckOut: string, nextGuests = guests) {
    setCheckIn(nextCheckIn)
    setCheckOut(nextCheckOut)
    setGuests(nextGuests)
    onDatesChange?.(nextCheckIn, nextCheckOut, nextGuests)
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    if (isGuest && !problem) book.mutate()
  }

  if (book.isSuccess) {
    const b = book.data.data
    return (
      <div role="status" className="space-y-3 text-center">
        <CircleCheck aria-hidden className="mx-auto size-12 text-emerald-600" strokeWidth={1.6} />
        <div>
          <p className="font-display text-xl font-bold text-navy-900">Đã gửi đơn</p>
          <p className="font-mono text-sm font-semibold text-navy-700">{b.code}</p>
        </div>
        <p className="rounded-xl bg-mist-100 px-3 py-2 text-sm text-ink">
          {formatDate(checkIn)} → {formatDate(checkOut)} · {guests} khách
          {b.totalPrice ? <b className="block text-navy-900">{formatVnd(b.totalPrice)}</b> : null}
        </p>
        <p className="text-xs text-muted">Chờ chủ nhà xác nhận, chưa trừ tiền</p>
        <Link to="/bookings" className="block w-full rounded-xl bg-ocean-500 py-3 text-sm font-semibold text-white hover:bg-navy-700">
          Xem đơn của tôi
        </Link>
      </div>
    )
  }

  const result = availability.data?.data
  const unavailable = result && !result.available
  const bookError = bookingErrorText(book.error)
  const rating = reviewedRating(homestay)
  const next = `/homestays/${homestay.id}?checkIn=${checkIn}&checkOut=${checkOut}&guests=${guests}#room-${room.id}`
  const weekend = room.weekendPrice ? weekendNights(checkIn, checkOut) : 0

  return (
    <form onSubmit={submit} aria-label={`Đặt ${room.name}`} className="space-y-4">
      <div>
        <div className="flex items-baseline justify-between gap-2">
          <p>
            <span className="text-2xl font-bold text-navy-900">{formatVnd(room.pricePerNight)}</span>
            <span className="text-sm text-muted"> / đêm</span>
          </p>
          <span className="flex items-center gap-1 text-sm text-ink">
            <Star aria-hidden className="size-4 fill-ocean-500 text-ocean-500" strokeWidth={1.8} />
            {rating != null ? (
              <>
                <b>{formatRating(rating)}</b>
                <span className="text-faint">· {homestay.reviewCount}</span>
              </>
            ) : (
              <b>Mới</b>
            )}
          </span>
        </div>
        <p className="text-sm text-muted">
          {room.name} · tối đa {room.capacity} khách
        </p>
      </div>

      <div className="overflow-hidden rounded-xl border border-silver-200">
        <div className="grid grid-cols-2 divide-x divide-silver-200">
          <Slot label="Nhận phòng">
            <input type="date" required min={todayVn()} value={checkIn} onChange={(e) => changeStay(e.target.value, checkOut)} className={field} />
          </Slot>
          <Slot label="Trả phòng">
            <input type="date" required min={addDays(checkIn, 1)} value={checkOut} onChange={(e) => changeStay(checkIn, e.target.value)} className={field} />
          </Slot>
        </div>
        <Slot label="Số khách" className="border-t border-silver-200">
          <input
            type="number"
            required
            min={1}
            max={room.capacity}
            value={guests}
            onChange={(e) => changeStay(checkIn, checkOut, Number(e.target.value))}
            className={field}
          />
        </Slot>
      </div>

      <div className="text-sm" aria-live="polite">
        <AvailabilityNote problem={problem} checking={availability.isFetching} error={availability.error} result={result} />
      </div>

      {result?.available && !problem && (
        <div className="space-y-1 text-sm">
          {result.nights > weekend && (
            <p className="flex justify-between text-muted">
              <span>{`${formatVnd(room.pricePerNight)} × ${result.nights - weekend} đêm`}</span>
              <span>{formatVnd(room.pricePerNight * (result.nights - weekend))}</span>
            </p>
          )}
          {weekend > 0 && (
            <p className="flex justify-between text-muted">
              <span>{`${formatVnd(room.weekendPrice!)} × ${weekend} đêm cuối tuần`}</span>
              <span>{formatVnd(room.weekendPrice! * weekend)}</span>
            </p>
          )}
          <p className="flex justify-between border-t border-line pt-2 font-bold text-navy-900">
            <span>{`Tổng · ${result.nights} đêm`}</span>
            <span>{formatVnd(result.totalPrice)}</span>
          </p>
        </div>
      )}
      {room.weekendPrice && !(result?.available && !problem && weekend > 0) ? (
        <p className="text-xs text-muted">{`Cuối tuần (T6, T7): ${formatVnd(room.weekendPrice)}/đêm`}</p>
      ) : null}

      {isGuest &&
        (noteOpen ? (
          <label className="block text-sm">
            <span className="mb-1 block font-medium text-ink">Ghi chú cho chủ nhà</span>
            <Textarea rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
          </label>
        ) : (
          <button type="button" onClick={() => setNoteOpen(true)} className="text-sm font-medium text-ocean-500 hover:underline">
            Thêm ghi chú cho chủ nhà
          </button>
        ))}

      {bookError && <Alert>{bookError}</Alert>}

      <div className="space-y-1.5">
        {isGuest ? (
          <Button type="submit" className="w-full py-3" disabled={!!problem || !!unavailable || book.isPending}>
            {book.isPending ? 'Đang đặt...' : 'Đặt phòng'}
          </Button>
        ) : user ? (
          <>
            <Button type="submit" className="w-full py-3" disabled>
              Đặt phòng
            </Button>
            <p className="text-center text-xs text-muted">Chỉ tài khoản khách mới đặt phòng được.</p>
          </>
        ) : (
          <Link
            to={`/login?next=${encodeURIComponent(next)}`}
            className="block w-full rounded-xl bg-ocean-500 py-3 text-center text-sm font-semibold text-white hover:bg-navy-700"
          >
            Đăng nhập để đặt
          </Link>
        )}
        <p className="text-center text-xs text-faint">Chưa trừ tiền, chủ nhà xác nhận đơn</p>
      </div>

      <div className="flex flex-wrap gap-2">
        <Pill icon={ShieldCheck}>{POLICY_LABELS[homestay.cancellationPolicy] ?? homestay.cancellationPolicy}</Pill>
        <Pill icon={Clock}>{`Nhận ${homestay.checkInTime ?? '14:00'} · Trả ${homestay.checkOutTime ?? '12:00'}`}</Pill>
      </div>
    </form>
  )
}
