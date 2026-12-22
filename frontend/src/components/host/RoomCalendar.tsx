import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useState, type CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { cx } from '../../lib/cx'
import { addDays, formatDayMonth, todayVn } from '../../lib/format'
import type { BookingStatus, CalendarBooking, HostCalendar } from '../../lib/types'

const weekday = (iso: string) => {
  const d = new Date(`${iso}T00:00:00Z`).getUTCDay()
  return d === 0 ? 'CN' : `T${d + 1}`
}

const BAR: Partial<Record<BookingStatus, string>> = {
  confirmed: 'bg-ocean-500 text-white',
  checked_in: 'bg-navy-900 text-white',
  completed: 'bg-mist-300 text-navy-900',
  pending: 'border border-dashed border-amber-400 bg-amber-50 text-amber-900',
}

const LEGEND: [BookingStatus, string][] = [
  ['pending', 'Chờ xác nhận'],
  ['confirmed', 'Đã xác nhận'],
  ['checked_in', 'Đang ở'],
  ['completed', 'Đã hoàn thành'],
]

const isWeekend = (iso: string) => [0, 6].includes(new Date(`${iso}T00:00:00Z`).getUTCDay())

type CalendarRoom = HostCalendar['rooms'][number]
type Group = { id: number; name: string; rooms: CalendarRoom[] }

/** Rooms grouped by homestay, in the order the API gave them. */
function groupByHomestay(rooms: CalendarRoom[]): Group[] {
  const groups = new Map<number, Group>()
  for (const r of rooms) {
    if (!groups.has(r.homestay.id)) groups.set(r.homestay.id, { ...r.homestay, rooms: [] })
    groups.get(r.homestay.id)!.rooms.push(r)
  }
  return [...groups.values()]
}

/** How many of these rooms are taken on the night of `day`. */
const takenOn = (rooms: CalendarRoom[], day: string) => rooms.filter((r) => r.bookings.some((b) => b.checkIn <= day && day < b.checkOut)).length

/** Share of open room-nights already taken in the window, 0–100. */
export function occupancy({ days, rooms }: HostCalendar): number {
  const open = rooms.filter((r) => r.status === 'active')
  const nights = open.length * days.length
  return nights ? Math.round((days.reduce((sum, d) => sum + takenOn(open, d), 0) / nights) * 100) : 0
}

/** Grid columns a stay covers inside the window: from max(checkIn, first day) up to (not incl.) min(checkOut, after last day). */
function span(b: CalendarBooking, days: string[]): { start: number; length: number } {
  const start = b.checkIn < days[0] ? 0 : days.indexOf(b.checkIn)
  const end = b.checkOut > days[days.length - 1] ? days.length : days.indexOf(b.checkOut)
  return { start, length: Math.max(1, end - start) }
}

/** Which end of a stay lies outside the window: that end is drawn flat, with an arrow, as the stay goes on there. */
function continues(b: CalendarBooking, days: string[]): 'before' | 'after' | 'both' | undefined {
  const before = b.checkIn < days[0]
  const after = b.checkOut > addDays(days[days.length - 1], 1)
  if (before && after) return 'both'
  if (before) return 'before'
  return after ? 'after' : undefined
}

/** One stay as a bar over its nights. A one-night bar only has room for the given name (the last word). */
function StayBar({ b, days }: { b: CalendarBooking; days: string[] }) {
  const { start, length } = span(b, days)
  const goesOn = continues(b, days)
  const cutLeft = goesOn === 'before' || goesOn === 'both'
  const cutRight = goesOn === 'after' || goesOn === 'both'
  const label = `${b.code} · ${b.guestName} · ${formatDayMonth(b.checkIn)}–${formatDayMonth(b.checkOut)}`
  return (
    <Link
      to={`/host/bookings?code=${b.code}`}
      title={label}
      aria-label={label}
      data-continues={goesOn}
      className={cx(
        'z-0 flex min-w-0 items-center px-1 py-1 text-xs font-medium hover:opacity-85',
        cutLeft ? 'ml-0' : 'ml-0.5 rounded-l-lg',
        cutRight ? 'mr-0' : 'mr-0.5 rounded-r-lg',
        BAR[b.status],
      )}
      style={{ gridRow: 1, gridColumn: `${start + 2} / span ${length}` }}
    >
      {cutLeft && <ChevronLeft aria-hidden className="size-3 shrink-0" />}
      <span className="min-w-0 flex-1 truncate">{length === 1 ? b.guestName.split(' ').pop() : b.guestName}</span>
      {cutRight && <ChevronRight aria-hidden className="size-3 shrink-0" />}
    </Link>
  )
}

/**
 * Read-only room × day grid; each stay is a bar linking to that booking. Homestays fold: the ones with guests
 * start open, the others show one line. Fits 14 days on desktop, scrolls sideways on phones.
 */
export default function RoomCalendar({ data }: { data: HostCalendar }) {
  const { days, rooms } = data
  const today = todayVn()
  const [toggled, setToggled] = useState<Record<number, boolean>>({})
  const groups = groupByHomestay(rooms)
  const isOpen = (g: Group) => toggled[g.id] ?? (groups.length === 1 || g.rooms.some((r) => r.bookings.length > 0))
  const allOpen = groups.every(isOpen)
  const grid: CSSProperties = { gridTemplateColumns: `var(--room-col) repeat(${days.length}, minmax(0, 1fr))` }
  const dayTint = (d: string) => (d === today ? 'bg-mist-100/60' : isWeekend(d) && 'bg-canvas')

  return (
    <div>
      <div className="overflow-x-auto rounded-2xl border border-line bg-white [--room-col:8rem] sm:[--room-col:16rem]">
        <div style={{ minWidth: `calc(var(--room-col) + ${days.length * 2.75}rem)` }}>
          <div className="grid border-b border-line text-center text-xs" style={grid}>
            <div className="sticky left-0 z-10 flex items-center bg-white px-3">
              {groups.length > 1 && (
                <button
                  type="button"
                  className="font-semibold text-ocean-500 hover:underline"
                  onClick={() => setToggled(Object.fromEntries(groups.map((g) => [g.id, !allOpen])))}
                >
                  {allOpen ? 'Thu gọn' : 'Mở tất cả'}
                </button>
              )}
            </div>
            {days.map((d) => (
              <div key={d} className={cx('py-2', d === today ? 'bg-mist-100 font-semibold text-navy-900' : isWeekend(d) && 'bg-canvas')}>
                <div>{weekday(d)}</div>
                <div className="text-muted">{formatDayMonth(d)}</div>
              </div>
            ))}
          </div>
          {groups.map((g) => (
            <div key={g.id} className="border-b border-line last:border-b-0">
              <div className="grid" style={grid}>
                <button
                  type="button"
                  aria-expanded={isOpen(g)}
                  title={g.name}
                  onClick={() => setToggled({ ...toggled, [g.id]: !isOpen(g) })}
                  className="sticky left-0 z-10 flex min-h-9 items-center gap-1 bg-white pl-1.5 pr-2 text-left text-xs font-semibold leading-tight text-navy-900 hover:bg-mist-100 sm:text-sm"
                >
                  <ChevronRight aria-hidden className={cx('size-4 shrink-0 text-faint transition-transform', isOpen(g) && 'rotate-90')} />
                  <span className="line-clamp-2 sm:line-clamp-1">{g.name}</span>
                </button>
                {days.map((d) => {
                  const taken = takenOn(g.rooms, d)
                  return (
                    <div key={d} className={cx('flex items-center justify-center text-xs', dayTint(d))}>
                      {taken > 0 && (
                        <span
                          title={`${taken}/${g.rooms.length} phòng có khách`}
                          className={cx('rounded-full px-1.5 py-0.5 font-semibold text-navy-900', taken === g.rooms.length ? 'bg-mist-300' : 'bg-mist-100')}
                        >
                          {taken}/{g.rooms.length}
                        </span>
                      )}
                    </div>
                  )
                })}
              </div>
              {isOpen(g) &&
                g.rooms.map((r) => (
                  <div key={r.id} className="grid items-center border-t border-mist-100" style={grid}>
                    <div
                      className={cx(
                        'sticky left-0 z-10 flex h-9 items-center bg-white pl-3 pr-2 text-xs leading-tight sm:pl-7 sm:text-[13px]',
                        r.status === 'inactive' && 'text-faint', // chỉ mờ tên phòng: đơn đã nhận vẫn phải đón khách
                      )}
                      title={r.name}
                      style={{ gridRow: 1, gridColumn: 1 }}
                    >
                      <span className="line-clamp-2 sm:line-clamp-1">{r.name}</span>
                      {r.status === 'inactive' && <span className="ml-1 shrink-0 text-xs text-muted">Tạm ngưng</span>}
                    </div>
                    {days.map((d, i) => (
                      <div key={d} className={cx('h-9 border-l border-mist-100', dayTint(d))} style={{ gridRow: 1, gridColumn: i + 2 }} />
                    ))}
                    {r.bookings.map((b) => (
                      <StayBar key={b.id} b={b} days={days} />
                    ))}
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
