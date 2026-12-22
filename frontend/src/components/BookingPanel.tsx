import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Check, CircleCheck, Clock, Minus, Plus, ShieldCheck, Star } from 'lucide-react'
import { useEffect, useRef, type FormEvent, type ReactNode, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { ApiError, apiFetch, errorMessage } from '../lib/api'
import { cx } from '../lib/cx'
import { addDays, formatDate, formatRating, formatVnd, nightsBetween, reviewedRating, todayVn } from '../lib/format'
import type { Availability, Booking, Homestay, Room } from '../lib/types'
import { datesProblem, lastFreeCancelDay, stayQuery, useAvailability, weekendNights, withCheckIn, type Stay } from './detail/stay'
import { Alert, Button, DateInput, Textarea } from './ui'

const OVERLAP_MESSAGE = 'Phòng đã có người đặt trong khoảng ngày này'
const isOverlap = (error: unknown) => error instanceof ApiError && error.code === 'BOOKING_OVERLAP'
const ctaLink = 'block w-full rounded-xl bg-navy-900 py-3 text-center text-sm font-semibold text-white hover:bg-navy-700'

/** One line under the dates: input problem, "checking...", server error, sold out, or available. */
function AvailabilityNote({ problem, checking, error, result }: { problem: string | null; checking: boolean; error: unknown; result?: Availability }) {
  if (problem) return <span className="text-rose-700">{problem}</span>
  if (checking) return <span className="text-muted">Đang kiểm tra phòng trống...</span>
  if (error) return <span className="text-rose-700">{errorMessage(error)}</span>
  if (!result) return null
  if (!result.available) return <span className="text-rose-700">{OVERLAP_MESSAGE}. Thử ngày hoặc phòng khác nhé.</span>
  return (
    <span className="flex items-center gap-1 font-medium text-navy-700">
      <Check aria-hidden className="size-4" strokeWidth={1.8} />
      Còn phòng những ngày này
    </span>
  )
}

const slotLabel = 'block text-[11px] font-semibold uppercase tracking-wide text-faint'
const field = 'w-full bg-transparent text-sm font-medium text-ink focus:outline-none'

function DateSlot({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block px-3 py-2">
      <span className={slotLabel}>{label}</span>
      {children}
    </label>
  )
}

function StepButton({ icon: Icon, label, disabled, onClick }: { icon: typeof Plus; label: string; disabled: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="flex size-9 items-center justify-center rounded-full border border-silver-200 text-navy-900 hover:bg-mist-100 disabled:cursor-not-allowed disabled:opacity-40"
    >
      <Icon aria-hidden className="size-4" strokeWidth={2} />
    </button>
  )
}

function InfoLine({ icon: Icon, children }: { icon: typeof Clock; children: ReactNode }) {
  return (
    <li className="flex items-center gap-2">
      <Icon aria-hidden className="size-4 shrink-0 text-navy-700" strokeWidth={1.8} />
      {children}
    </li>
  )
}

/** After booking: the code, what was booked, and what happens next. Takes focus so phones scroll to it. */
function Booked({ booking, room, homestay, stay, guests }: { booking: Booking; room: Room; homestay: Homestay; stay: Stay; guests: number }) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => box.current?.focus(), [])
  const steps = ['Đã gửi đơn', 'Chờ chủ nhà xác nhận', `Nhận phòng từ ${homestay.checkInTime ?? '14:00'}, ${formatDate(stay.checkIn)}`]
  return (
    <div ref={box} tabIndex={-1} role="status" className="scroll-mt-40 space-y-4 focus:outline-none">
      <div className="text-center">
        <CircleCheck aria-hidden className="mx-auto size-12 text-emerald-600" strokeWidth={1.6} />
        <p className="mt-2 font-display text-xl font-bold text-navy-900">Đã gửi đơn</p>
        <p className="text-sm text-muted">
          Mã đơn <b className="select-all font-mono text-base text-navy-900">{booking.code}</b>
        </p>
      </div>
      <div className="rounded-xl bg-mist-100 px-4 py-3 text-sm">
        <p className="font-semibold text-ink">{room.name}</p>
        <p className="text-muted">
          {formatDate(stay.checkIn)} → {formatDate(stay.checkOut)}
        </p>
        <p className="mt-1 flex justify-between gap-2">
          <span className="text-muted">
            {nightsBetween(stay.checkIn, stay.checkOut)} đêm · {guests} khách
          </span>
          {booking.totalPrice ? <b className="text-navy-900">{formatVnd(booking.totalPrice)}</b> : null}
        </p>
      </div>
      <ol className="space-y-2 text-sm">
        {steps.map((text, i) => (
          <li key={text} className={cx('flex items-center gap-2', i === 1 ? 'font-semibold text-ink' : 'text-muted')}>
            <span
              aria-hidden
              className={cx('flex size-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold', i === 0 ? 'bg-emerald-600 text-white' : i === 1 ? 'bg-amber-100 text-amber-800' : 'bg-mist-100 text-navy-700')}
            >
              {i === 0 ? <Check className="size-3" strokeWidth={3} /> : i + 1}
            </span>
            {text}
          </li>
        ))}
      </ol>
      <div className="space-y-1.5">
        <Link to="/bookings" className={ctaLink}>
          Xem đơn của tôi
        </Link>
        <p className="text-center text-xs text-faint">Chưa trừ tiền · hủy miễn phí khi đơn còn chờ</p>
      </div>
    </div>
  )
}

/**
 * The detail page's booking box. Anyone can pick dates and see availability, the total and the policies;
 * only a logged-in guest can send the booking. A visitor gets a login link that keeps the chosen dates.
 */
export default function BookingPanel({ room, homestay, stay, onStayChange }: { room: Room; homestay: Homestay; stay: Stay; onStayChange: (stay: Stay) => void }) {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const { checkIn, checkOut } = stay
  const guests = stay.guests ?? Math.min(2, room.capacity)
  const [note, setNote] = useState('')
  const [noteOpen, setNoteOpen] = useState(false)
  const badDates = datesProblem(stay)
  const problem = badDates ?? (guests > room.capacity ? `Phòng này tối đa ${room.capacity} khách.` : null)
  const isGuest = user?.role === 'guest'
  const isOwner = user?.id === homestay.hostId

  const availability = useAvailability(room.id, stay)
  const book = useMutation({
    mutationFn: () =>
      apiFetch<Booking>('/bookings', {
        method: 'POST',
        json: { roomId: room.id, checkIn, checkOut, numGuests: guests, ...(note ? { note } : {}) },
      }),
    // The room's calendar changed either way. When someone else was faster, show it now; after our own booking only
    // mark it old, or the room just booked would turn "Đã kín" in front of the guest.
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['availability', room.id], refetchType: 'none' }),
    onError: () => queryClient.invalidateQueries({ queryKey: ['availability', room.id] }),
  })

  function submit(e: FormEvent) {
    e.preventDefault()
    if (isGuest && !problem) book.mutate()
  }

  if (book.isSuccess) return <Booked booking={book.data.data} room={room} homestay={homestay} stay={stay} guests={guests} />

  const result = availability.data?.data
  const open = result?.available && !problem ? result : null
  const unavailable = result && !result.available
  // An overlap already shows under the dates once availability has been checked again.
  const bookError = book.error && !(isOverlap(book.error) && unavailable) ? errorMessage(book.error) : null
  const rating = reviewedRating(homestay)
  const next = `/homestays/${homestay.id}${stayQuery({ ...stay, guests })}#room-${room.id}`
  const weekend = room.weekendPrice && !badDates ? weekendNights(stay) : 0
  const freeUntil = badDates ? null : lastFreeCancelDay(homestay.cancellationPolicy, checkIn)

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
        <p className="text-sm text-muted">{room.name}</p>
      </div>

      <div className="overflow-hidden rounded-xl border border-silver-200">
        <div className="grid grid-cols-2 divide-x divide-silver-200">
          {/* A cleared date is ignored: the box always holds a real stay. */}
          <DateSlot label="Nhận phòng">
            <DateInput bare required aria-label="Nhận phòng" min={todayVn()} value={checkIn} onChange={(e) => e.target.value && onStayChange(withCheckIn(stay, e.target.value))} className={field} />
          </DateSlot>
          <DateSlot label="Trả phòng">
            <DateInput bare required aria-label="Trả phòng" min={addDays(checkIn, 1)} value={checkOut} onChange={(e) => e.target.value && onStayChange({ ...stay, checkOut: e.target.value })} className={field} />
          </DateSlot>
        </div>
        <div role="group" aria-label="Số khách" className="flex items-center justify-between border-t border-silver-200 px-3 py-2">
          <div>
            <span className={slotLabel}>Số khách</span>
            <span className="text-xs text-muted">tối đa {room.capacity}</span>
          </div>
          <div className="flex items-center gap-2">
            <StepButton icon={Minus} label="Bớt khách" disabled={guests <= 1} onClick={() => onStayChange({ ...stay, guests: guests - 1 })} />
            <output className="w-6 text-center font-semibold tabular-nums text-ink">{guests}</output>
            <StepButton icon={Plus} label="Thêm khách" disabled={guests >= room.capacity} onClick={() => onStayChange({ ...stay, guests: guests + 1 })} />
          </div>
        </div>
      </div>

      <div className="text-sm" aria-live="polite">
        <AvailabilityNote problem={problem} checking={availability.isFetching} error={availability.error} result={result} />
      </div>

      {open && (
        <div className="space-y-1 text-sm">
          {open.nights > weekend && (
            <p className="flex justify-between text-muted">
              <span>{`${formatVnd(room.pricePerNight)} × ${open.nights - weekend} đêm`}</span>
              <span>{formatVnd(room.pricePerNight * (open.nights - weekend))}</span>
            </p>
          )}
          {weekend > 0 && (
            <p className="flex justify-between text-muted">
              <span>{`${formatVnd(room.weekendPrice!)} × ${weekend} đêm cuối tuần`}</span>
              <span>{formatVnd(room.weekendPrice! * weekend)}</span>
            </p>
          )}
          <p className="flex justify-between border-t border-line pt-2 text-base font-bold text-navy-900">
            <span>{`Tổng · ${open.nights} đêm`}</span>
            <span>{formatVnd(open.totalPrice)}</span>
          </p>
        </div>
      )}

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
        {!user ? (
          <Link to={`/login?next=${encodeURIComponent(next)}`} className={ctaLink}>
            Đăng nhập để đặt
          </Link>
        ) : isOwner ? (
          <Link to="/host/rooms" className={ctaLink}>
            Quản lý phòng của bạn
          </Link>
        ) : (
          <Button type="submit" className="w-full py-3" disabled={!isGuest || !!problem || !!unavailable || book.isPending}>
            {book.isPending ? 'Đang đặt...' : 'Đặt phòng'}
          </Button>
        )}
        <p className="text-center text-xs text-muted">
          {isOwner ? 'Khách nhìn thấy khung đặt phòng này.' : user && !isGuest ? 'Chỉ tài khoản khách mới đặt phòng được.' : 'Chưa trừ tiền, chủ nhà xác nhận đơn'}
        </p>
      </div>

      <ul className="space-y-1.5 border-t border-line pt-3 text-xs text-muted">
        {!badDates && (
          <InfoLine icon={ShieldCheck}>
            {freeUntil ? (
              <span>
                Hủy miễn phí đến hết <b className="text-ink">{formatDate(freeUntil)}</b>
              </span>
            ) : (
              'Sát ngày: đơn đã xác nhận cần chủ nhà duyệt hủy'
            )}
          </InfoLine>
        )}
        <InfoLine icon={Clock}>{`Nhận từ ${homestay.checkInTime ?? '14:00'} · Trả trước ${homestay.checkOutTime ?? '12:00'}`}</InfoLine>
      </ul>
    </form>
  )
}
