import { Star } from 'lucide-react'
import { useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { ApiError, errorMessage } from '../lib/api'
import { formatRating, reviewedRating } from '../lib/format'
import { stayProblem } from '../lib/stay'
import type { Homestay, Room } from '../lib/types'
import { useAvailability } from '../lib/useAvailability'
import AvailabilityNote from './booking/AvailabilityNote'
import Booked from './booking/Booked'
import BookingAction from './booking/BookingAction'
import BookingTerms from './booking/BookingTerms'
import NightPrice from './booking/NightPrice'
import PriceBreakdown from './booking/PriceBreakdown'
import StayPicker from './booking/StayPicker'
import { useBookRoom } from './booking/useBookRoom'
import { stayQuery, type Stay } from './detail/stayUrl'
import { Alert, Textarea } from './ui'

function PriceHeader({ room, homestay, stay }: { room: Room; homestay: Homestay; stay: Stay }) {
  const rating = reviewedRating(homestay)
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2">
        <NightPrice room={room} stay={stay} amountClass="text-2xl font-bold text-navy-900" unitClass="text-sm text-muted" />
        <span className="flex shrink-0 items-center gap-1 text-sm text-ink">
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
  )
}

/** Ô ghi chú, ban đầu chỉ là một đường link cho gọn. */
function NoteField({ note, onChange }: { note: string; onChange: (note: string) => void }) {
  const [open, setOpen] = useState(false)
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="text-sm font-medium text-ocean-500 hover:underline">
        Thêm ghi chú cho chủ nhà
      </button>
    )
  }
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-medium text-ink">Ghi chú cho chủ nhà</span>
      <Textarea rows={2} maxLength={1000} value={note} onChange={(e) => onChange(e.target.value)} />
    </label>
  )
}

type Props = { room: Room; homestay: Homestay; stay: Stay; onStayChange: (stay: Stay) => void }

/**
 * Khung đặt phòng ở trang chi tiết. Ai cũng chọn được ngày và xem giá, nhưng chỉ khách đã đăng nhập mới đặt được.
 * Người chưa đăng nhập được dẫn sang trang đăng nhập, sau đó quay lại đúng phòng và ngày đã chọn.
 */
export default function BookingPanel({ room, homestay, stay, onStayChange }: Props) {
  const { user } = useAuth()
  const [note, setNote] = useState('')
  const booking = useBookRoom(room.id)
  const { checkIn, checkOut } = stay
  const availability = useAvailability(room.id, checkIn, checkOut)
  const result = availability.data?.data

  const guests = stay.guests ?? Math.min(2, room.capacity)
  const dateProblem = stayProblem(checkIn, checkOut)
  const guestProblem = guests > room.capacity ? `Phòng này tối đa ${room.capacity} khách.` : null
  const problem = dateProblem ?? guestProblem
  const soldOut = result !== undefined && !result.available
  const hasDates = checkIn !== '' && checkOut !== ''
  const canBook = user?.role === 'guest' && hasDates && !problem
  const sending = useRef(false) // booking.isPending đổi chậm hơn một nhịp, không chặn kịp cú bấm đúp rất nhanh

  function submit(e: FormEvent) {
    e.preventDefault()
    if (!canBook || sending.current) return
    sending.current = true
    const input = { roomId: room.id, checkIn, checkOut, numGuests: guests, note: note || undefined }
    booking.mutate(input, { onSettled: () => (sending.current = false) })
  }

  if (booking.isSuccess) return <Booked booking={booking.data.data} room={room} homestay={homestay} stay={stay} guests={guests} />

  // Lỗi "trùng ngày" đã hiện ngay dưới ô chọn ngày (AvailabilityNote) thì không hiện thêm lần nữa.
  const overlapShown = soldOut && booking.error instanceof ApiError && booking.error.code === 'BOOKING_OVERLAP'
  const thisPage = `/homestays/${homestay.id}${stayQuery({ ...stay, guests })}#room-${room.id}`

  return (
    <form onSubmit={submit} aria-label={`Đặt ${room.name}`} className="space-y-4">
      <PriceHeader room={room} homestay={homestay} stay={stay} />
      <StayPicker stay={stay} guests={guests} capacity={room.capacity} onChange={onStayChange} />
      <div className="text-sm" aria-live="polite">
        <AvailabilityNote problem={problem} checking={availability.isFetching} error={availability.error} result={result} />
      </div>
      {hasDates && result?.available && !problem && <PriceBreakdown room={room} stay={stay} quote={result} />}
      {user?.role === 'guest' && <NoteField note={note} onChange={setNote} />}
      {user?.role === 'guest' && !user.phone && (
        <p className="text-sm text-muted">
          Bạn chưa có số điện thoại để chủ nhà gọi.{' '}
          <Link to="/account" className="font-semibold text-ocean-500 hover:underline">
            Thêm số
          </Link>
        </p>
      )}
      {booking.error && !overlapShown && <Alert>{errorMessage(booking.error)}</Alert>}
      <BookingAction
        user={user}
        isOwner={user?.id === homestay.hostId}
        loginHref={`/login?next=${encodeURIComponent(thisPage)}`}
        disabled={problem !== null || soldOut || !hasDates}
        hasDates={hasDates}
        sending={booking.isPending}
      />
      <BookingTerms homestay={homestay} checkIn={dateProblem || !hasDates ? null : checkIn} />
    </form>
  )
}
