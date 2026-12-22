import { ChevronLeft, ChevronRight } from 'lucide-react'
import type { CSSProperties, ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { cx } from '../../lib/cx'
import { addDays, formatDayMonth, formatPeriod } from '../../lib/format'
import type { BookingStatus, CalendarBooking, RoomBlock } from '../../lib/types'

export const STAY_COLOR: Partial<Record<BookingStatus, string>> = {
  confirmed: 'bg-ocean-500 text-white',
  checked_in: 'bg-navy-900 text-white',
  completed: 'bg-mist-300 text-navy-900',
  pending: 'border border-dashed border-amber-400 bg-amber-50 text-amber-900',
}

/** Xám có vạch chéo: khác hẳn các màu của đơn, kể cả khi in đen trắng. */
export const BLOCK_COLOR = 'bg-[repeating-linear-gradient(135deg,#d3dce9_0_5px,#eef3fb_5px_10px)] text-muted'

type Period = { checkIn: string; checkOut: string }

/** Những cột của lịch mà kỳ ở chiếm: từ ngày nhận phòng tới hết đêm cuối, phần nằm ngoài lịch thì cắt đi. */
function columns({ checkIn, checkOut }: Period, days: string[]): { start: number; length: number } {
  const start = checkIn < days[0] ? 0 : days.indexOf(checkIn)
  const end = checkOut > days[days.length - 1] ? days.length : days.indexOf(checkOut)
  return { start, length: Math.max(1, end - start) }
}

/** Đầu nào của kỳ ở còn kéo dài ra ngoài lịch: đầu đó vẽ phẳng, có mũi tên. */
function continues({ checkIn, checkOut }: Period, days: string[]): 'before' | 'after' | 'both' | undefined {
  const before = checkIn < days[0]
  const after = checkOut > addDays(days[days.length - 1], 1)
  if (before && after) return 'both'
  if (before) return 'before'
  return after ? 'after' : undefined
}

/** Hình dạng chung của một thanh trên lịch. */
function barShape(period: Period, days: string[]) {
  const { start, length } = columns(period, days)
  const goesOn = continues(period, days)
  const cutLeft = goesOn === 'before' || goesOn === 'both'
  const cutRight = goesOn === 'after' || goesOn === 'both'
  const style: CSSProperties = { gridRow: 1, gridColumn: `${start + 2} / span ${length}` }
  const className = cx(
    'z-0 flex min-w-0 items-center px-1 py-1 text-xs font-medium hover:opacity-85',
    cutLeft ? 'ml-0' : 'ml-0.5 rounded-l-lg',
    cutRight ? 'mr-0' : 'mr-0.5 rounded-r-lg',
  )
  const withArrows = (text: ReactNode) => (
    <>
      {cutLeft && <ChevronLeft aria-hidden className="size-3 shrink-0" />}
      <span className="min-w-0 flex-1 truncate">{text}</span>
      {cutRight && <ChevronRight aria-hidden className="size-3 shrink-0" />}
    </>
  )
  return { length, goesOn, style, className, withArrows }
}

/** Một đơn trên lịch, bấm vào thì mở đơn. Đơn một đêm chỉ đủ chỗ cho tên gọi (từ cuối của họ tên). */
export function StayBar({ booking, days }: { booking: CalendarBooking; days: string[] }) {
  const { length, goesOn, style, className, withArrows } = barShape(booking, days)
  const label = `${booking.code} · ${booking.guestName} · ${formatDayMonth(booking.checkIn)}–${formatDayMonth(booking.checkOut)}`
  return (
    <Link to={`/host/bookings?code=${booking.code}`} title={label} aria-label={label} data-continues={goesOn} className={cx(className, STAY_COLOR[booking.status])} style={style}>
      {withArrows(length === 1 ? booking.guestName.split(' ').pop() : booking.guestName)}
    </Link>
  )
}

/** Những ngày chủ nhà đã chặn, bấm vào để mở lại. */
export function BlockBar({ block, days, onClick }: { block: RoomBlock; days: string[]; onClick: () => void }) {
  const { goesOn, style, className, withArrows } = barShape({ checkIn: block.from, checkOut: addDays(block.to, 1) }, days)
  const label = `Đã chặn ${formatPeriod(block)}${block.reason ? ` · ${block.reason}` : ''}`
  return (
    <button type="button" title={label} aria-label={label} data-continues={goesOn} className={cx(className, BLOCK_COLOR, 'text-left')} style={style} onClick={onClick}>
      {withArrows(block.reason || 'Chặn')}
    </button>
  )
}
