import type { CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { cx } from '../../lib/cx'
import { formatDayMonth, todayVn } from '../../lib/format'
import type { BookingStatus, CalendarBooking, HostCalendar } from '../../lib/types'

const weekday = (iso: string) => {
  const d = new Date(`${iso}T00:00:00Z`).getUTCDay()
  return d === 0 ? 'CN' : `T${d + 1}`
}

const BAR: Partial<Record<BookingStatus, string>> = {
  confirmed: 'bg-ocean-500 text-white',
  checked_in: 'bg-navy-900 text-white',
  pending: 'border border-dashed border-amber-400 bg-amber-50 text-amber-900',
}

const LEGEND: [BookingStatus, string][] = [
  ['pending', 'Chờ duyệt'],
  ['confirmed', 'Đã xác nhận'],
  ['checked_in', 'Đang ở'],
]

const isWeekend = (iso: string) => [0, 6].includes(new Date(`${iso}T00:00:00Z`).getUTCDay())

/** Grid columns a stay covers inside the window: from max(checkIn, first day) up to (not incl.) min(checkOut, after last day). */
function span(b: CalendarBooking, days: string[]): { start: number; length: number } {
  const start = b.checkIn < days[0] ? 0 : days.indexOf(b.checkIn)
  const end = b.checkOut > days[days.length - 1] ? days.length : days.indexOf(b.checkOut)
  return { start, length: Math.max(1, end - start) }
}

/** Read-only room × day grid; each stay is a bar linking to that booking. Scrolls sideways on small screens. */
export default function RoomCalendar({ data }: { data: HostCalendar }) {
  const { days, rooms } = data
  const today = todayVn()
  const grid: CSSProperties = { gridTemplateColumns: `clamp(8rem, 34vw, 11rem) repeat(${days.length}, minmax(2.75rem, 1fr))` }
  const homestays = [...new Map(rooms.map((r) => [r.homestay.id, r.homestay])).values()]

  return (
    <div>
    <div className="overflow-x-auto rounded-2xl border border-line bg-white">
      <div className="min-w-max">
        <div className="grid border-b border-line text-center text-xs" style={grid}>
          <div className="sticky left-0 bg-white" />
          {days.map((d) => (
            <div key={d} className={cx('py-2', d === today ? 'bg-mist-100 font-semibold text-navy-900' : isWeekend(d) && 'bg-canvas')}>
              <div>{weekday(d)}</div>
              <div className="text-muted">{formatDayMonth(d)}</div>
            </div>
          ))}
        </div>
        {homestays.map((h) => (
          <div key={h.id}>
            <div className="sticky left-0 bg-white px-3 pb-1 pt-3 text-sm font-semibold text-navy-900">{h.name}</div>
            {rooms
              .filter((r) => r.homestay.id === h.id)
              .map((r) => (
                <div key={r.id} className={cx('grid items-center border-t border-mist-100', r.status === 'inactive' && 'opacity-50')} style={grid}>
                  <div className="sticky left-0 z-10 line-clamp-2 bg-white px-3 text-xs leading-tight sm:text-sm" title={r.name} style={{ gridRow: 1, gridColumn: 1 }}>
                    {r.name}
                    {r.status === 'inactive' && <span className="ml-1 text-xs text-muted">Tạm ngưng</span>}
                  </div>
                  {days.map((d, i) => (
                    <div
                      key={d}
                      className={cx('h-10 border-l border-mist-100', d === today ? 'bg-mist-100/60' : isWeekend(d) && 'bg-canvas')}
                      style={{ gridRow: 1, gridColumn: i + 2 }}
                    />
                  ))}
                  {r.bookings.map((b) => {
                    const { start, length } = span(b, days)
                    const label = `${b.code} · ${b.guestName} · ${formatDayMonth(b.checkIn)}–${formatDayMonth(b.checkOut)}`
                    return (
                      <Link
                        key={b.id}
                        to={`/host/bookings?code=${b.code}`}
                        title={label}
                        aria-label={label}
                        className={cx('z-0 mx-0.5 truncate rounded-lg px-2 py-1 text-xs font-medium', BAR[b.status])}
                        style={{ gridRow: 1, gridColumn: `${start + 2} / span ${length}` }}
                      >
                        {b.guestName}
                      </Link>
                    )
                  })}
                </div>
              ))}
          </div>
        ))}
        {rooms.length === 0 && <p className="p-4 text-sm text-muted">Chưa có phòng.</p>}
      </div>
    </div>
    <div className="mt-2 flex flex-wrap gap-4 text-xs text-muted">
      {LEGEND.map(([status, label]) => (
        <span key={status} className="inline-flex items-center gap-1.5">
          <span className={cx('inline-block h-3 w-6 rounded', BAR[status])} />
          {label}
        </span>
      ))}
    </div>
    </div>
  )
}
