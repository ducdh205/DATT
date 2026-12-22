import { ArrowRight, MessageSquareText, Phone } from 'lucide-react'
import { STATUS_LABELS, STATUS_TONES, formatDayMonth, formatTime, formatVnd, nightsBetween } from '../../lib/format'
import type { Booking } from '../../lib/types'
import { Badge, Button, Card } from '../ui'
import GuestRequests from './GuestRequests'
import HostCancel from './HostCancel'
import StayActions, { type ActionResult } from './StayActions'
import { stayTiming } from './stayTiming'
import UndoStep from './UndoStep'

type Props = {
  booking: Booking
  today: string
  showStatus: boolean
  busy: boolean
  onDecide: (action: 'confirm' | 'reject') => void
  onResult: (result: ActionResult) => void
}

/** Một đơn: khách, ngày ở, phòng, giá. Máy tính xếp ngang bốn cột, điện thoại xếp dọc. */
export default function BookingCard({ booking, today, showStatus, busy, onDecide, onResult }: Props) {
  const timing = stayTiming(booking, today)
  return (
    <Card className="grid gap-x-6 gap-y-2 text-sm lg:grid-cols-[14rem_16rem_minmax(0,1fr)_15rem]">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 lg:block lg:space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-base font-semibold text-navy-900">{booking.guest?.name ?? booking.code}</span>
          {showStatus && <Badge tone={STATUS_TONES[booking.status]}>{STATUS_LABELS[booking.status]}</Badge>}
          <GuestRequests booking={booking} />
        </div>
        {booking.guest?.phone && (
          <a href={`tel:${booking.guest.phone}`} className="inline-flex items-center gap-1 font-medium text-ocean-500">
            <Phone aria-hidden className="size-3.5" />
            {booking.guest.phone}
          </a>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-x-3 lg:block lg:space-y-1">
        <p className="flex items-center gap-1.5 text-base font-semibold text-navy-900">
          {formatDayMonth(booking.checkIn)}
          <ArrowRight aria-hidden className="size-3.5 shrink-0 text-faint" />
          {formatDayMonth(booking.checkOut)}
          {timing && (
            <Badge tone={timing.tone} className="ml-1">
              {timing.label}
            </Badge>
          )}
        </p>
        <p className="text-muted">
          {nightsBetween(booking.checkIn, booking.checkOut)} đêm · {booking.numGuests} khách
        </p>
      </div>
      <div className="min-w-0 space-y-1">
        <p className="font-medium text-ink">{booking.room?.name}</p>
        <p className="text-muted">{booking.room?.homestay?.name}</p>
        {booking.note && (
          <p className="flex items-start gap-1.5 text-ink">
            <MessageSquareText aria-hidden className="mt-0.5 size-4 shrink-0 text-ocean-500" />
            <span className="min-w-0 [overflow-wrap:anywhere]">{booking.note}</span>
          </p>
        )}
        {(booking.checkedInAt || booking.checkedOutAt) && (
          <p className="text-muted">
            {booking.checkedInAt && `Nhận lúc ${formatTime(booking.checkedInAt)}`}
            {booking.checkedInAt && booking.checkedOutAt && ' · '}
            {booking.checkedOutAt && `Trả lúc ${formatTime(booking.checkedOutAt)}`}
          </p>
        )}
        {booking.statusReason && <p className="text-muted [overflow-wrap:anywhere]">Lý do: {booking.statusReason}</p>}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 lg:flex-col lg:items-end lg:justify-start">
        <p className="flex items-baseline gap-2 lg:flex-row-reverse">
          <span className="text-lg font-semibold text-navy-900">{formatVnd(booking.totalPrice)}</span>
          <span className="font-mono text-xs text-faint">{booking.code}</span>
        </p>
        {booking.status === 'pending' && (
          <div className="flex gap-2">
            <Button disabled={busy} onClick={() => onDecide('confirm')}>
              Xác nhận
            </Button>
            <Button variant="secondary" disabled={busy} onClick={() => onDecide('reject')}>
              Từ chối
            </Button>
          </div>
        )}
        <div className="flex flex-wrap gap-2 lg:justify-end">
          <StayActions booking={booking} today={today} onResult={onResult} />
          <HostCancel booking={booking} today={today} onResult={onResult} />
        </div>
        <div className="text-muted">
          <UndoStep booking={booking} onResult={onResult} />
        </div>
      </div>
    </Card>
  )
}
