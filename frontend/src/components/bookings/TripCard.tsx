import { ArrowRight, CalendarCog, Clock, MapPin, Moon, ShieldCheck, Users, type LucideIcon } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { cx } from '../../lib/cx'
import { STATUS_LABELS, STATUS_TONES, formatDate, formatVnd, nightsBetween, todayVn } from '../../lib/format'
import SafeImage from '../SafeImage'
import { Badge, Button } from '../ui'
import BookingContact from './BookingContact'
import CancelForm from './CancelForm'
import EditStayForm from './EditStayForm'
import RequestStatus from './RequestStatus'
import { countdown, isLateCancel, lastFreeCancelDay, weekday, type MyBooking } from './myBooking'

function DateBlock({ label, date, time }: { label: string; date: string; time: string }) {
  return (
    <div>
      <p className="text-xs text-muted">{label}</p>
      <p className="whitespace-nowrap font-bold text-navy-900 sm:text-lg">
        {weekday(date)}, {formatDate(date)}
      </p>
      <p className="text-xs text-muted">{time}</p>
    </div>
  )
}

/** One line on what happens next: waiting for the host, or until when cancelling is free. */
function nextStep(b: MyBooking): { icon: LucideIcon; text: string } | null {
  if (b.status === 'checked_in' || b.cancelRequested) return null
  if (b.homestayPaused) return { icon: ShieldCheck, text: 'Hủy miễn phí bất cứ lúc nào' }
  if (b.status === 'pending') return { icon: Clock, text: 'Chờ chủ nhà trả lời · hủy miễn phí' }
  if (isLateCancel(b)) return { icon: ShieldCheck, text: 'Hủy cần chủ nhà đồng ý' }
  const last = lastFreeCancelDay(b)
  return last ? { icon: ShieldCheck, text: `Hủy miễn phí đến hết ${formatDate(last)}` } : null
}

/** An upcoming or current stay: countdown, dates with check-in times, address, and change / cancel. */
export default function TripCard({ booking: b, onEdited, onCancelled }: {
  booking: MyBooking
  onEdited: (message: string) => void
  onCancelled: (awaitingHost: boolean) => void
}) {
  const [open, setOpen] = useState<'edit' | 'cancel' | null>(null)
  const place = b.room?.homestay
  const address = [place?.address, place?.district, place?.province].filter(Boolean).join(', ')
  const canCancel = b.status !== 'checked_in' && !b.cancelRequested
  // Past the free days, moving the dates would be a way around the host's approval.
  const change = b.dateChangeRequest
  const canEdit = canCancel && !change && !b.homestayPaused && !isLateCancel(b) && b.checkIn >= todayVn()
  const next = nextStep(b)
  const close = () => setOpen(null)

  return (
    <article className="overflow-hidden rounded-2xl border border-line bg-white shadow-[0_4px_20px_-8px_rgba(11,42,91,0.12)]">
      <div className="sm:flex">
        <div className="relative sm:w-64 sm:shrink-0">
          <SafeImage src={b.room?.coverImage} alt={b.room?.name ?? b.code} className="h-40 sm:h-full" />
          <span className="absolute left-3 top-3 rounded-full bg-navy-900 px-3 py-1 text-sm font-bold text-white shadow">{countdown(b)}</span>
        </div>
        <div className="min-w-0 flex-1 space-y-4 p-4 sm:p-5">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={STATUS_TONES[b.status]}>{STATUS_LABELS[b.status]}</Badge>
              {b.cancelRequested && <Badge tone="amber">Chờ chủ nhà duyệt hủy</Badge>}
              {change && <Badge tone="amber">Chờ chủ nhà duyệt đổi ngày</Badge>}
              <span className="ml-auto font-mono text-xs text-muted">{b.code}</span>
            </div>
            {place && !b.homestayPaused && (
              <Link to={`/homestays/${place.id}`} className="block text-lg font-bold text-navy-900 hover:text-ocean-500 hover:underline">
                {place.name}
              </Link>
            )}
            {place && b.homestayPaused && <p className="text-lg font-bold text-navy-900">{place.name}</p>}
            <p className="text-sm text-muted">{b.room?.name}</p>
            {address && (
              <a
                href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`}
                target="_blank"
                rel="noreferrer"
                className="flex items-start gap-1 text-sm font-medium text-ocean-500 hover:underline"
              >
                <MapPin aria-hidden className="mt-0.5 size-4 shrink-0" strokeWidth={1.8} />
                {address}
              </a>
            )}
            <BookingContact booking={b} />
          </div>

          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <DateBlock label="Nhận phòng" date={b.checkIn} time={`từ ${place?.checkInTime ?? '14:00'}`} />
              <ArrowRight aria-hidden className="size-5 shrink-0 text-faint max-sm:hidden" strokeWidth={1.8} />
              <DateBlock label="Trả phòng" date={b.checkOut} time={`trước ${place?.checkOutTime ?? '12:00'}`} />
            </div>
            <div className="flex flex-1 flex-wrap items-center justify-between gap-x-3 gap-y-1">
              <p className="flex gap-3 whitespace-nowrap text-sm text-ink">
                <span className="flex items-center gap-1">
                  <Moon aria-hidden className="size-4 text-muted" strokeWidth={1.8} />
                  {nightsBetween(b.checkIn, b.checkOut)} đêm
                </span>
                <span className="flex items-center gap-1">
                  <Users aria-hidden className="size-4 text-muted" strokeWidth={1.8} />
                  {b.numGuests} khách
                </span>
              </p>
              <span className="text-xl font-bold text-navy-900">{formatVnd(b.totalPrice)}</span>
            </div>
          </div>

          {b.homestayPaused && (
            <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-ink">
              Homestay này đang tạm ngừng trên HST. Đơn của bạn chưa bị hủy, nhưng {b.host?.phone ? 'hãy gọi chủ nhà hỏi lại trước khi đi' : 'có thể sẽ không có người đón'}. Bạn hủy được ngay nếu muốn tìm chỗ khác.
            </p>
          )}
          <RequestStatus booking={b} onWithdrawn={() => onEdited('Đã rút lại yêu cầu, đơn giữ như cũ')} />

          {(next || canCancel) && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
              {next && (
                <p className="flex items-center gap-1.5 text-sm text-muted">
                  <next.icon aria-hidden className="size-4 shrink-0" strokeWidth={1.8} />
                  {next.text}
                </p>
              )}
              {canCancel && !open && (
                <div className={cx('flex gap-2 max-sm:w-full', !next && 'ml-auto')}>
                  {canEdit && (
                    <Button variant="secondary" className="max-sm:flex-1" onClick={() => setOpen('edit')}>
                      <CalendarCog aria-hidden className="size-4" strokeWidth={1.8} />
                      Sửa đơn
                    </Button>
                  )}
                  <Button variant="secondary" className="max-sm:flex-1" onClick={() => setOpen('cancel')}>
                    Hủy đơn
                  </Button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
      {open === 'edit' && (
        <EditStayForm
          booking={b}
          onClose={close}
          onDone={(message) => {
            close()
            onEdited(message)
          }}
        />
      )}
      {open === 'cancel' && (
        <CancelForm
          booking={b}
          onClose={close}
          onDone={(awaiting) => {
            close()
            onCancelled(awaiting)
          }}
        />
      )}
    </article>
  )
}
