import { BedDouble, ChevronRight, ClipboardCheck, DoorOpen, Inbox, LogIn, LogOut, Phone, type LucideIcon } from 'lucide-react'
import { Link } from 'react-router-dom'
import { cx } from '../../lib/cx'
import { formatDayMonth } from '../../lib/format'
import type { Booking, HostOverview } from '../../lib/types'
import { Card } from '../ui'
import GuestRequests from './GuestRequests'
import StayActions, { type ActionResult } from './StayActions'
import StayFlags from './StayFlags'

/** Biểu tượng, con số lớn và nhãn: phần đầu của mỗi ô. */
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

/** Một khách: tên, phòng, ngày ở, số điện thoại và nút nhận hoặc trả phòng. */
function StayRow({ booking, today, onResult }: { booking: Booking; today: string; onResult: (result: ActionResult) => void }) {
  return (
    <li className="space-y-2.5 py-3 text-sm last:pb-0">
      <div className="space-y-0.5">
        <div className="flex flex-wrap items-center gap-2">
          <Link to={`/host/bookings?code=${booking.code}`} className="font-semibold text-navy-900 hover:underline">
            {booking.guest?.name}
          </Link>
          <StayFlags flags={booking.flags} />
          <GuestRequests booking={booking} />
        </div>
        <p className="text-ink">{booking.room?.name}</p>
        <p className="text-muted">
          {formatDayMonth(booking.checkIn)}–{formatDayMonth(booking.checkOut)} · {booking.numGuests} khách
        </p>
        {booking.guest?.phone && (
          <a href={`tel:${booking.guest.phone}`} className="inline-flex items-center gap-1 font-medium text-ocean-500">
            <Phone aria-hidden className="size-3.5" />
            {booking.guest.phone}
          </a>
        )}
      </div>
      <StayActions booking={booking} today={today} onResult={onResult} />
    </li>
  )
}

type ColumnProps = { icon: LucideIcon; label: string; items: Booking[]; today: string; onResult: (result: ActionResult) => void }

/** Một cột: bao nhiêu khách, rồi từng khách. */
function Column({ icon, label, items, today, onResult }: ColumnProps) {
  return (
    <Card className={cx('flex flex-col', items.length > 0 && 'col-span-2 lg:col-span-1')}>
      <Count icon={icon} value={items.length} label={label} />
      {items.length === 0 ? (
        <p className="hidden flex-1 items-center justify-center text-sm text-faint lg:flex">Không có khách</p>
      ) : (
        <ul className="mt-3 divide-y divide-mist-100 border-t border-mist-100 lg:max-h-96 lg:overflow-y-auto">
          {items.map((booking) => (
            <StayRow key={booking.id} booking={booking} today={today} onResult={onResult} />
          ))}
        </ul>
      )}
    </Card>
  )
}

type Props = { overview: HostOverview; today: string; homestayId: string; onResult: (result: ActionResult) => void }

/** Bảng hôm nay: đơn chờ, phòng trống, rồi ba cột khách đến, đang ở và trả phòng. */
export default function TodayBoard({ overview, today, homestayId, onResult }: Props) {
  const homestayFilter = homestayId ? `&homestayId=${homestayId}` : '' // đang xem một homestay thì sang trang đơn vẫn lọc theo nó
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
      <div className="col-span-2 grid grid-cols-2 gap-3 lg:col-span-1 lg:grid-cols-1 lg:content-start lg:gap-4">
        <Link
          to={`/host/bookings?status=pending${homestayFilter}`}
          aria-label={`${overview.pendingCount} đơn chờ xác nhận`}
          className={cx(
            'group flex items-center justify-between rounded-2xl border p-3 transition-colors hover:border-navy-700 sm:p-4',
            overview.pendingCount > 0 ? 'border-amber-300 bg-amber-50' : 'border-line bg-white',
          )}
        >
          <Count icon={ClipboardCheck} value={overview.pendingCount} label="đơn chờ xác nhận" alert={overview.pendingCount > 0} />
          <ChevronRight aria-hidden className="hidden size-5 shrink-0 text-faint transition-transform group-hover:translate-x-0.5 sm:block" />
        </Link>
        <div className="flex items-center rounded-2xl border border-line bg-white p-3 sm:p-4">
          <Count icon={DoorOpen} value={`${overview.freeTonight}/${overview.totalActiveRooms}`} label="phòng trống tối nay" />
        </div>
        {overview.waitingRequestCount > 0 && (
          <Link
            to="/host/approvals"
            aria-label={`${overview.waitingRequestCount} yêu cầu của khách chờ trả lời`}
            className="col-span-2 flex items-center rounded-2xl border border-amber-300 bg-amber-50 p-3 transition-colors hover:border-navy-700 sm:p-4 lg:col-span-1"
          >
            <Count icon={Inbox} value={overview.waitingRequestCount} label="khách xin hủy, đổi ngày" alert />
          </Link>
        )}
      </div>
      <Column icon={LogIn} label="khách đến" items={overview.arrivals} today={today} onResult={onResult} />
      <Column icon={BedDouble} label="khách đang ở" items={overview.inHouse} today={today} onResult={onResult} />
      <Column icon={LogOut} label="khách trả phòng" items={overview.departures} today={today} onResult={onResult} />
    </div>
  )
}
