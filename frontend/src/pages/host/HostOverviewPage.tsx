import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import RoomCalendar from '../../components/host/RoomCalendar'
import StayActions from '../../components/host/StayActions'
import StayFlags from '../../components/host/StayFlags'
import { Button, Card, PageAlert, PageTitle, QueryStatus, Select } from '../../components/ui'
import { apiFetch } from '../../lib/api'
import { addDays, formatDate, formatDayMonth, todayVn } from '../../lib/format'
import type { Booking, Homestay, HostCalendar, HostOverview } from '../../lib/types'

const WINDOW = 14

function StayRow({ b, today, onError }: { b: Booking; today: string; onError: (m: string) => void }) {
  return (
    <li className="space-y-1 py-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium">{b.guest?.name}</span>
        {b.guest?.phone && <span className="text-muted">{b.guest.phone}</span>}
        <StayFlags flags={b.flags} />
      </div>
      <p className="text-muted">
        {b.room?.name} · {formatDate(b.checkIn)} → {formatDate(b.checkOut)} · {b.numGuests} khách
      </p>
      <StayActions booking={b} today={today} onError={onError} />
    </li>
  )
}

function Column({ title, items, today, onError }: { title: string; items: Booking[]; today: string; onError: (m: string) => void }) {
  return (
    <Card>
      <h2 className="font-semibold text-navy-900">
        {title} <span className="text-muted">({items.length})</span>
      </h2>
      {items.length === 0 ? (
        <p className="pt-3 text-sm text-muted">Không có</p>
      ) : (
        <ul className="divide-y divide-mist-100">
          {items.map((b) => (
            <StayRow key={b.id} b={b} today={today} onError={onError} />
          ))}
        </ul>
      )}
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

  return (
    <div>
      <PageTitle
        actions={
          <Select aria-label="Homestay" value={homestayId} onChange={(e) => setHomestayId(e.target.value)} className="w-56">
            <option value="">Tất cả homestay</option>
            {homestays.data?.data.map((h) => (
              <option key={h.id} value={h.id}>
                {h.name}
              </option>
            ))}
          </Select>
        }
      >
        Tổng quan
      </PageTitle>
      {error && <PageAlert>{error}</PageAlert>}
      <QueryStatus query={overview} />
      {o && (
        <>
          <p className="mb-4 text-muted">
            Hôm nay {formatDayMonth(o.date)} · Trống tối nay: {o.freeTonight}/{o.totalActiveRooms} phòng
          </p>
          {o.staleConfirmedCount > 0 && (
            <PageAlert tone="info">
              Có {o.staleConfirmedCount} đơn đã qua ngày trả phòng nhưng chưa được đánh dấu —{' '}
              <Link to="/host/bookings?status=confirmed" className="font-semibold underline">
                xem Đơn đặt
              </Link>
            </PageAlert>
          )}
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            <Column title="Sắp đến" items={o.arrivals} today={today} onError={setError} />
            <Column title="Đang ở" items={o.inHouse} today={today} onError={setError} />
            <Column title="Trả phòng hôm nay" items={o.departures} today={today} onError={setError} />
            <Card>
              <h2 className="font-semibold text-navy-900">Chờ duyệt</h2>
              <p className="pt-3 text-sm">
                <Link to="/host/bookings?status=pending" className="font-semibold text-navy-900 underline">
                  {o.pendingCount} đơn chờ duyệt
                </Link>
              </p>
            </Card>
          </div>
        </>
      )}

      <div className="mb-3 mt-10 flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-2xl font-bold text-navy-900">Lịch phòng</h2>
        <div className="flex gap-2">
          <Button variant="secondary" aria-label="14 ngày trước" onClick={() => setFrom(addDays(from, -WINDOW))}>
            ‹
          </Button>
          <Button variant="secondary" onClick={() => setFrom(today)}>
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
