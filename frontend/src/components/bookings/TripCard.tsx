import { useQuery } from '@tanstack/react-query'
import { ArrowRight, CalendarCog, Clock, MapPin, Moon, Phone, ShieldCheck, Users, type LucideIcon } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { apiFetch } from '../../lib/api'
import { cx } from '../../lib/cx'
import { STATUS_LABELS, STATUS_TONES, formatDayMonth, formatVnd, nightsBetween, todayVn } from '../../lib/format'
import { queryKeys } from '../../lib/queryKeys'
import type { Homestay } from '../../lib/types'
import SafeImage from '../SafeImage'
import { Badge, Button } from '../ui'
import CancelForm from './CancelForm'
import EditStayForm from './EditStayForm'
import { countdown, isLateCancel, lastFreeCancelDay, weekday, type MyBooking } from './myBooking'

function DateBlock({ label, date, time }: { label: string; date: string; time: string }) {
  return (
    <div>
      <p className="text-xs text-muted">{label}</p>
      <p className="whitespace-nowrap text-lg font-bold text-navy-900">
        {weekday(date)}, {formatDayMonth(date)}
      </p>
      <p className="text-xs text-muted">{time}</p>
    </div>
  )
}

/** One line on what happens next: waiting for the host, or until when cancelling is free. */
function nextStep(b: MyBooking): { icon: LucideIcon; text: string } | null {
  if (b.status === 'checked_in' || b.cancelRequested) return null
  if (b.status === 'pending') return { icon: Clock, text: 'Chờ chủ nhà trả lời · hủy miễn phí' }
  if (isLateCancel(b)) return { icon: ShieldCheck, text: 'Hủy cần chủ nhà đồng ý' }
  const last = lastFreeCancelDay(b)
  return last ? { icon: ShieldCheck, text: `Hủy miễn phí đến hết ${formatDayMonth(last)}` } : null
}

/** An upcoming or current stay: countdown, dates with check-in times, address, and change / cancel. */
export default function TripCard({ booking: b, onEdited, onCancelled }: {
  booking: MyBooking
  onEdited: (message: string) => void
  onCancelled: (awaitingHost: boolean) => void
}) {
  const [open, setOpen] = useState<'edit' | 'cancel' | null>(null)
  const place = b.room?.homestay
  // Address and check-in times are on the homestay, not on the booking.
  const homestay = useQuery({
    queryKey: queryKeys.homestay(String(place?.id)),
    queryFn: () => apiFetch<Homestay>(`/homestays/${place?.id}`),
    enabled: !!place,
  }).data?.data
  const address = [homestay?.address, homestay?.district, place?.province].filter(Boolean).join(', ')
  const canCancel = b.status !== 'checked_in' && !b.cancelRequested
  // Past the free days, moving the dates would be a way around the host's approval.
  const change = b.dateChangeRequest
  const canEdit = canCancel && !change && !isLateCancel(b) && b.checkIn >= todayVn()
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
            {place && (
              <Link to={`/homestays/${place.id}`} className="block text-lg font-bold text-navy-900 hover:text-ocean-500 hover:underline">
                {place.name}
              </Link>
            )}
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
            {b.host?.phone && (
              <a href={`tel:${b.host.phone}`} className="flex w-fit items-center gap-1 text-sm font-medium text-ocean-500 hover:underline">
                <Phone aria-hidden className="size-4 shrink-0" strokeWidth={1.8} />
                {b.host.name} · {b.host.phone}
              </a>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            <div className="flex items-center gap-4">
              <DateBlock label="Nhận phòng" date={b.checkIn} time={`từ ${homestay?.checkInTime ?? '14:00'}`} />
              <ArrowRight aria-hidden className="size-5 text-faint" strokeWidth={1.8} />
              <DateBlock label="Trả phòng" date={b.checkOut} time={`trước ${homestay?.checkOutTime ?? '12:00'}`} />
            </div>
            <div className="flex flex-1 items-center justify-between gap-3">
              <p className="flex gap-3 text-sm text-ink">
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

          {change && (
            <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-ink">
              Xin đổi sang {formatDayMonth(change.checkIn)} → {formatDayMonth(change.checkOut)}, {change.numGuests} khách, {formatVnd(change.totalPrice)}. Trong lúc
              chờ, đơn vẫn giữ ngày ở trên.
            </p>
          )}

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
