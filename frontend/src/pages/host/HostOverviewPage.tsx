import { useQuery } from '@tanstack/react-query'
import { BedDouble, ChevronRight, ClipboardCheck, DoorOpen, LogIn, LogOut, Phone, type LucideIcon } from 'lucide-react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import RoomCalendar, { occupancy } from '../../components/host/RoomCalendar'
import StayActions, { type ActionResult } from '../../components/host/StayActions'
import StayFlags from '../../components/host/StayFlags'
import { Button, Card, PageAlert, PageTitle, QueryStatus, Select } from '../../components/ui'
import { apiFetch } from '../../lib/api'
import { cx } from '../../lib/cx'
import { addDays, formatDayMonth, todayVn } from '../../lib/format'
import { queryKeys } from '../../lib/queryKeys'
import type { Booking, Homestay, HostCalendar, HostOverview } from '../../lib/types'

const WINDOW = 14

/** Icon, big number and label: the head of every card on this page. */
function Count({ icon: Icon, value, label, alert }: { icon: LucideIcon; value: string | number; label: string; alert?: boolean }) {
  return (
    <div className="flex items-center gap-3">
      <span className={cx('flex size-9 shrink-0 items-center justify-center rounded-xl sm:size-10', alert ? 'bg-amber-100 text-amber-800' : 'bg-mist-100 text-navy-900')}>
        <Icon aria-hidden className="size-5" />
      </span>
      <div className="min-w-0">
        <p className="font-display text-2xl font-bold leading-tight text-navy-900">{value}</p>
        <p className="text-sm leading-snug text-muted">{label}</p>
      </div>
    </div>
  )
}

function StayRow({ b, today, onResult }: { b: Booking; today: string; onResult: (r: ActionResult) => void }) {
  return (
    <li className="space-y-2.5 py-3 text-sm last:pb-0">
      <div className="space-y-0.5">
        <div className="flex flex-wrap items-center gap-2">
          <Link to={`/host/bookings?code=${b.code}`} className="font-semibold text-navy-900 hover:underline">
            {b.guest?.name}
          </Link>
          <StayFlags flags={b.flags} />
        </div>
        <p className="text-ink">{b.room?.name}</p>
        <p className="text-muted">
          {formatDayMonth(b.checkIn)}–{formatDayMonth(b.checkOut)} · {b.numGuests} khách
        </p>
        {b.guest?.phone && (
          <a href={`tel:${b.guest.phone}`} className="inline-flex items-center gap-1 font-medium text-ocean-500">
            <Phone aria-hidden className="size-3.5" />
            {b.guest.phone}
          </a>
        )}
      </div>
      <StayActions booking={b} today={today} onResult={onResult} />
    </li>
  )
}

/** One column of today's board: how many, then who. */
function Board({ icon, label, items, today, onResult }: { icon: LucideIcon; label: string; items: Booking[]; today: string; onResult: (r: ActionResult) => void }) {
  return (
    <Card className={cx('flex flex-col', items.length > 0 && 'col-span-2 lg:col-span-1')}>
      <Count icon={icon} value={items.length} label={label} />
      {items.length === 0 ? (
        <p className="hidden flex-1 items-center justify-center text-sm text-faint lg:flex">Không có khách</p>
      ) : (
        <ul className="mt-3 divide-y divide-mist-100 border-t border-mist-100 lg:max-h-96 lg:overflow-y-auto">
          {items.map((b) => (
            <StayRow key={b.id} b={b} today={today} onResult={onResult} />
          ))}
        </ul>
      )}
    </Card>
  )
}

/** Host landing page: who arrives, who is in, who leaves today, and a 14-day room calendar. */
export default function HostOverviewPage() {
  const today = todayVn()
  // homestay and calendar start live in the URL, so Back from a booking returns to the same view
  const [params, setParams] = useSearchParams()
  const homestayId = params.get('homestayId') ?? ''
  const from = params.get('from') ?? today
  const [result, setResult] = useState<ActionResult>({})
  const hs = homestayId ? `homestayId=${homestayId}` : ''

  function setParam(key: string, value: string) {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: true })
  }
  const showFrom = (day: string) => setParam('from', day === today ? '' : day)

  const homestays = useQuery({ queryKey: queryKeys.hostHomestays, queryFn: () => apiFetch<Homestay[]>('/host/homestays') })
  const overview = useQuery({
    queryKey: queryKeys.hostOverview(homestayId),
    queryFn: () => apiFetch<HostOverview>(`/host/overview${hs ? `?${hs}` : ''}`),
  })
  const calendar = useQuery({
    queryKey: queryKeys.hostCalendar(from, homestayId),
    queryFn: () => apiFetch<HostCalendar>(`/host/calendar?from=${from}&days=${WINDOW}${hs ? `&${hs}` : ''}`),
    placeholderData: (previous) => previous, // keep the grid on screen while the next 14 days load
  })
  const o = overview.data?.data

  return (
    <div>
      <PageTitle
        actions={
          <Select aria-label="Homestay" value={homestayId} onChange={(e) => setParam('homestayId', e.target.value)} className="sm:w-64">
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
      {result.done && <PageAlert tone="success">{result.done}</PageAlert>}
      {result.error && <PageAlert>{result.error}</PageAlert>}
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
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
            <div className="col-span-2 grid grid-cols-2 gap-3 lg:col-span-1 lg:grid-cols-1 lg:content-start lg:gap-4">
              <Link
                to="/host/bookings?status=pending"
                aria-label={`${o.pendingCount} đơn chờ xác nhận`}
                className={cx(
                  'group flex items-center justify-between rounded-2xl border p-3 transition-colors hover:border-navy-700 sm:p-4',
                  o.pendingCount > 0 ? 'border-amber-300 bg-amber-50' : 'border-line bg-white',
                )}
              >
                <Count icon={ClipboardCheck} value={o.pendingCount} label="đơn chờ xác nhận" alert={o.pendingCount > 0} />
                <ChevronRight aria-hidden className="hidden size-5 shrink-0 text-faint transition-transform group-hover:translate-x-0.5 sm:block" />
              </Link>
              <div className="flex items-center rounded-2xl border border-line bg-white p-3 sm:p-4">
                <Count icon={DoorOpen} value={`${o.freeTonight}/${o.totalActiveRooms}`} label="phòng trống tối nay" />
              </div>
            </div>
            <Board icon={LogIn} label="khách đến" items={o.arrivals} today={today} onResult={setResult} />
            <Board icon={BedDouble} label="khách đang ở" items={o.inHouse} today={today} onResult={setResult} />
            <Board icon={LogOut} label="khách trả phòng" items={o.departures} today={today} onResult={setResult} />
          </div>
        </>
      )}

      <div className="mb-3 mt-8 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-baseline gap-x-3">
          <h2 className="font-display text-2xl font-bold text-navy-900">Lịch phòng</h2>
          <p className="text-sm text-muted">
            {formatDayMonth(from)}–{formatDayMonth(addDays(from, WINDOW - 1))}
            {calendar.data && !calendar.isPlaceholderData && (
              <>
                {' · '}lấp đầy <b className="text-navy-900">{occupancy(calendar.data.data)}%</b>
              </>
            )}
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" aria-label="14 ngày trước" onClick={() => showFrom(addDays(from, -WINDOW))}>
            ‹
          </Button>
          <Button variant="secondary" disabled={from === today} onClick={() => showFrom(today)}>
            Hôm nay
          </Button>
          <Button variant="secondary" aria-label="14 ngày sau" onClick={() => showFrom(addDays(from, WINDOW))}>
            ›
          </Button>
        </div>
      </div>
      <QueryStatus query={calendar} />
      {calendar.data && (
        <div className={cx('transition-opacity', calendar.isPlaceholderData && 'pointer-events-none opacity-50')}>
          <RoomCalendar data={calendar.data.data} />
        </div>
      )}
    </div>
  )
}
