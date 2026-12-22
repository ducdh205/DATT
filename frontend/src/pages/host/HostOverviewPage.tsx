import { useQuery } from '@tanstack/react-query'
import { BedDouble, ClipboardCheck, DoorOpen, LogIn, LogOut, Phone } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import RoomCalendar from '../../components/host/RoomCalendar'
import StayActions from '../../components/host/StayActions'
import StayFlags from '../../components/host/StayFlags'
import { Button, Card, PageAlert, PageTitle, QueryStatus, Select } from '../../components/ui'
import { apiFetch } from '../../lib/api'
import { cx } from '../../lib/cx'
import { addDays, formatDayMonth, todayVn } from '../../lib/format'
import type { Booking, Homestay, HostCalendar, HostOverview } from '../../lib/types'

const WINDOW = 14

/** One big number on the overview; `to` makes the whole tile a link, `alert` paints it amber. */
function Stat({ icon, label, value, to, alert, className }: { icon: ReactNode; label: string; value: string | number; to?: string; alert?: boolean; className?: string }) {
  const body = (
    <div
      className={cx(
        'flex h-full items-center gap-2.5 rounded-2xl border p-3 sm:gap-3 sm:p-4',
        alert ? 'border-amber-300 bg-amber-50' : 'border-line bg-white',
        to && 'transition-colors hover:border-navy-700',
      )}
    >
      <span className={cx('flex size-8 shrink-0 items-center justify-center rounded-xl sm:size-10', alert ? 'bg-amber-100 text-amber-800' : 'bg-mist-100 text-navy-900')}>
        {icon}
      </span>
      <div className="min-w-0">
        <p className="font-display text-2xl font-bold leading-tight text-navy-900">{value}</p>
        <p className="text-sm leading-snug text-muted">{label}</p>
      </div>
    </div>
  )
  return to ? (
    <Link to={to} aria-label={`${value} ${label}`} className={className}>
      {body}
    </Link>
  ) : (
    <div className={className}>{body}</div>
  )
}

function StayRow({ b, today, onError }: { b: Booking; today: string; onError: (m: string) => void }) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
      <div className="min-w-0 space-y-0.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold text-navy-900">{b.guest?.name}</span>
          <StayFlags flags={b.flags} />
        </div>
        <p className="text-muted">
          {b.room?.name} · {formatDayMonth(b.checkIn)}–{formatDayMonth(b.checkOut)} · {b.numGuests} khách
        </p>
        {b.guest?.phone && (
          <a href={`tel:${b.guest.phone}`} className="inline-flex items-center gap-1 font-medium text-ocean-500">
            <Phone aria-hidden className="size-3.5" />
            {b.guest.phone}
          </a>
        )}
      </div>
      <StayActions booking={b} today={today} onError={onError} />
    </li>
  )
}

/** A list of today's stays; hidden when empty (the stat tile already says 0). */
function Section({ title, items, today, onError }: { title: string; items: Booking[]; today: string; onError: (m: string) => void }) {
  if (items.length === 0) return null
  return (
    <Card>
      <h2 className="font-semibold text-navy-900">
        {title} <span className="text-muted">({items.length})</span>
      </h2>
      <ul className="divide-y divide-mist-100">
        {items.map((b) => (
          <StayRow key={b.id} b={b} today={today} onError={onError} />
        ))}
      </ul>
    </Card>
  )
}

/** Host landing page: who arrives, who is in, who leaves today, and a 14-day room calendar. */
export default function HostOverviewPage() {
  const today = todayVn()
  const [homestayId, setHomestayId] = useState('')
  const [from, setFrom] = useState(today)
  const [error, setError] = useState<string | null>(null)
  const hs = homestayId ? `homestayId=${homestayId}` : ''

  const homestays = useQuery({ queryKey: ['host', 'homestays'], queryFn: () => apiFetch<Homestay[]>('/host/homestays') })
  const overview = useQuery({
    queryKey: ['host', 'overview', homestayId],
    queryFn: () => apiFetch<HostOverview>(`/host/overview${hs ? `?${hs}` : ''}`),
  })
  const calendar = useQuery({
    queryKey: ['host', 'calendar', from, homestayId],
    queryFn: () => apiFetch<HostCalendar>(`/host/calendar?from=${from}&days=${WINDOW}${hs ? `&${hs}` : ''}`),
  })
  const o = overview.data?.data
  const quietDay = o && o.arrivals.length + o.inHouse.length + o.departures.length === 0

  return (
    <div>
      <PageTitle
        actions={
          <Select aria-label="Homestay" value={homestayId} onChange={(e) => setHomestayId(e.target.value)} className="sm:w-64">
            <option value="">Tất cả homestay</option>
            {homestays.data?.data.map((h) => (
              <option key={h.id} value={h.id}>
                {h.name}
              </option>
            ))}
          </Select>
        }
      >
        Hôm nay{o ? `, ${formatDayMonth(o.date)}` : ''}
      </PageTitle>
      {error && <PageAlert>{error}</PageAlert>}
      <QueryStatus query={overview} />
      {o && (
        <>
          {o.staleConfirmedCount > 0 && (
            <PageAlert tone="info">
              {o.staleConfirmedCount} đơn đã qua ngày trả phòng chưa đánh dấu —{' '}
              <Link to="/host/bookings?status=confirmed" className="font-semibold underline">
                xem
              </Link>
            </PageAlert>
          )}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            <Stat
              icon={<ClipboardCheck aria-hidden className="size-5" />}
              label="đơn chờ duyệt"
              value={o.pendingCount}
              to="/host/bookings?status=pending"
              alert={o.pendingCount > 0}
              className="col-span-2 lg:col-span-1"
            />
            <Stat icon={<LogIn aria-hidden className="size-5" />} label="khách sắp đến" value={o.arrivals.length} />
            <Stat icon={<BedDouble aria-hidden className="size-5" />} label="khách đang ở" value={o.inHouse.length} />
            <Stat icon={<LogOut aria-hidden className="size-5" />} label="khách trả phòng" value={o.departures.length} />
            <Stat icon={<DoorOpen aria-hidden className="size-5" />} label="phòng trống tối nay" value={`${o.freeTonight}/${o.totalActiveRooms}`} />
          </div>
          <div className="mt-4 grid gap-4 lg:grid-cols-3">
            <Section title="Sắp đến" items={o.arrivals} today={today} onError={setError} />
            <Section title="Đang ở" items={o.inHouse} today={today} onError={setError} />
            <Section title="Trả phòng hôm nay" items={o.departures} today={today} onError={setError} />
          </div>
          {quietDay && <p className="mt-4 text-sm text-muted">Hôm nay không có khách đến hay đi.</p>}
        </>
      )}

      <div className="mb-3 mt-10 flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-2xl font-bold text-navy-900">Lịch phòng 14 ngày</h2>
        <div className="flex gap-2">
          <Button variant="secondary" aria-label="14 ngày trước" onClick={() => setFrom(addDays(from, -WINDOW))}>
            ‹
          </Button>
          <Button variant="secondary" disabled={from === today} onClick={() => setFrom(today)}>
            Hôm nay
          </Button>
          <Button variant="secondary" aria-label="14 ngày sau" onClick={() => setFrom(addDays(from, WINDOW))}>
            ›
          </Button>
        </div>
      </div>
      <QueryStatus query={calendar} />
      {calendar.data && <RoomCalendar data={calendar.data.data} />}
    </div>
  )
}
