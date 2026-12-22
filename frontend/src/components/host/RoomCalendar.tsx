import { ChevronRight } from 'lucide-react'
import { useState, type CSSProperties } from 'react'
import { cx } from '../../lib/cx'
import { formatDayMonth, todayVn } from '../../lib/format'
import type { BookingStatus, HostCalendar, RoomBlock } from '../../lib/types'
import { BLOCK_COLOR, BlockBar, STAY_COLOR, StayBar } from './CalendarBars'
import { groupByHomestay, takenOn, type CalendarRoom, type HomestayGroup } from './calendarRooms'

const weekday = (iso: string) => {
  const d = new Date(`${iso}T00:00:00Z`).getUTCDay()
  return d === 0 ? 'CN' : `T${d + 1}`
}

const LEGEND: [BookingStatus, string][] = [
  ['pending', 'Chờ xác nhận'],
  ['confirmed', 'Đã xác nhận'],
  ['checked_in', 'Đang ở'],
  ['completed', 'Đã hoàn thành'],
]

const isWeekend = (iso: string) => [0, 6].includes(new Date(`${iso}T00:00:00Z`).getUTCDay())

type Props = { data: HostCalendar; onOpenBlock: (room: CalendarRoom, block: RoomBlock) => void }

/**
 * Room × day grid; each stay is a bar linking to that booking, closed days are bars that open `onOpenBlock`.
 * Homestays fold: the ones with guests or closed days start open, the others show one line. Fits 14 days on desktop, scrolls sideways on phones.
 */
export default function RoomCalendar({ data, onOpenBlock }: Props) {
  const { days, rooms } = data
  const today = todayVn()
  const [toggled, setToggled] = useState<Record<number, boolean>>({})
  const groups = groupByHomestay(rooms)
  const isOpen = (g: HomestayGroup<CalendarRoom>) => toggled[g.id] ?? (groups.length === 1 || g.rooms.some((r) => r.bookings.length > 0 || r.blocks.length > 0))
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
                      <StayBar key={b.id} booking={b} days={days} />
                    ))}
                    {r.blocks.map((block) => (
                      <BlockBar key={block.id} block={block} days={days} onClick={() => onOpenBlock(r, block)} />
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
            <span className={cx('inline-block h-3 w-6 rounded', STAY_COLOR[status])} />
            {label}
          </span>
        ))}
        <span className="inline-flex items-center gap-1.5">
          <span className={cx('inline-block h-3 w-6 rounded', BLOCK_COLOR)} />
          Đã chặn
        </span>
      </div>
    </div>
  )
}
