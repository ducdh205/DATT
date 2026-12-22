import { ChevronDown } from 'lucide-react'
import { cx } from '../../lib/cx'
import { STATUS_LABELS, STATUS_TONES, formatDate, formatDayMonth, formatVnd, nightsBetween } from '../../lib/format'
import type { AdminBooking } from '../../lib/types'
import { Badge } from '../ui'
import BookingDetails from './BookingDetails'
import { soonLabel } from './bookingFilters'

type Props = {
  booking: AdminBooking
  today: string
  open: boolean
  busy: boolean
  onToggle: () => void
  onCancel: () => void
}

/** Một đơn trong bảng của admin. Bấm vào dòng để mở hoặc đóng phần chi tiết. */
export default function BookingRow({ booking, today, open, busy, onToggle, onCancel }: Props) {
  const soon = soonLabel(booking, today)
  return (
    <>
      <tr className={cx('cursor-pointer hover:bg-mist-100/50', open && 'bg-canvas')} onClick={onToggle}>
        <td className="font-mono text-xs font-medium">{booking.code}</td>
        <td className="max-lg:order-2 max-lg:basis-full lg:max-w-44">
          <p className="truncate">{booking.guest.name}</p>
          <p className="truncate text-xs text-muted" title={booking.guest.email}>
            {booking.guest.email}
          </p>
        </td>
        <td className="max-lg:order-3 max-lg:basis-full lg:max-w-52">
          <p className="truncate" title={booking.room.homestay.name}>
            {booking.room.homestay.name}
          </p>
          <p className="truncate text-xs text-muted" title={booking.room.name}>
            {booking.room.name}
          </p>
        </td>
        <td className="whitespace-nowrap tabular-nums max-lg:order-4">
          {formatDayMonth(booking.checkIn)} → {formatDate(booking.checkOut)}
          <p className="text-xs text-muted">
            {soon && <span className="font-semibold text-amber-800">{soon} · </span>}
            {nightsBetween(booking.checkIn, booking.checkOut)} đêm · {booking.numGuests} khách
          </p>
        </td>
        <td className="whitespace-nowrap font-medium tabular-nums max-lg:order-5 max-lg:ml-auto">{formatVnd(booking.totalPrice)}</td>
        <td className="max-lg:ml-auto">
          <Badge tone={STATUS_TONES[booking.status]}>{STATUS_LABELS[booking.status]}</Badge>
        </td>
        <td className="text-right">
          <button type="button" aria-expanded={open} aria-label={`Chi tiết đơn ${booking.code}`} className="rounded-lg p-1 text-muted hover:bg-mist-100 hover:text-navy-900">
            <ChevronDown aria-hidden className={cx('size-4 transition-transform', open && 'rotate-180')} />
          </button>
        </td>
      </tr>
      {open && (
        <tr className="max-lg:border-t-0! max-lg:pt-0!">
          <td colSpan={7} className="max-lg:basis-full lg:p-0!">
            <BookingDetails booking={booking} busy={busy} onCancel={onCancel} />
          </td>
        </tr>
      )}
    </>
  )
}
