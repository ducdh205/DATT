import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { cx } from '../../lib/cx'
import { formatDate, formatDateTime } from '../../lib/format'
import type { AdminBooking } from '../../lib/types'
import { Badge, Button } from '../ui'
import { canCancel } from './bookingFilters'

function Item({ label, children, wide }: { label: string; children: ReactNode; wide?: boolean }) {
  return (
    <div className={cx('min-w-0', wide && 'sm:col-span-2 xl:col-span-3')}>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="break-words">{children}</dd>
    </div>
  )
}

/** Tên người dùng, bấm vào thì mở trang người dùng đã lọc sẵn. */
function UserLink({ search, name }: { search: string; name: string }) {
  return (
    <Link to={`/admin/users?q=${encodeURIComponent(search)}`} className="font-medium hover:underline">
      {name}
    </Link>
  )
}

/** Mọi thông tin của một đơn, mở ra dưới dòng của đơn đó. Trường không có giá trị thì không hiện. */
export default function BookingDetails({ booking, onCancel, busy }: { booking: AdminBooking; onCancel: () => void; busy: boolean }) {
  const { homestay } = booking.room
  return (
    <div className="bg-canvas text-sm max-lg:mt-2 max-lg:rounded-xl max-lg:p-3 lg:px-4 lg:py-4">
      <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2 xl:grid-cols-3">
        <Item label="Khách">
          {booking.guest.email ? <UserLink search={booking.guest.email} name={booking.guest.name} /> : booking.guest.name}
          <p className="text-muted">{booking.guest.email ?? 'Khách gọi điện, chủ nhà nhập đơn'}</p>
          {booking.guest.phone && (
            <a href={`tel:${booking.guest.phone}`} className="text-ocean-500 hover:underline">
              {booking.guest.phone}
            </a>
          )}
        </Item>
        <Item label="Homestay">
          <Link to={`/homestays/${homestay.id}`} className="font-medium hover:underline">
            {homestay.name}
          </Link>
          <p className="text-muted">{booking.room.name}</p>
        </Item>
        <Item label="Chủ nhà">
          <UserLink search={homestay.host.name} name={homestay.host.name} />{' '}
          {homestay.host.status === 'locked' && <Badge tone="rose">Bị khóa</Badge>}
        </Item>
        <Item label="Ngày ở">
          {formatDate(booking.checkIn)} → {formatDate(booking.checkOut)}
        </Item>
        <Item label="Đặt lúc">{formatDateTime(booking.createdAt)}</Item>
        {booking.checkedInAt && <Item label="Đã nhận phòng">{formatDateTime(booking.checkedInAt)}</Item>}
        {booking.checkedOutAt && <Item label="Đã trả phòng">{formatDateTime(booking.checkedOutAt)}</Item>}
        {booking.note && <Item label={booking.guestId === null ? 'Ghi chú của chủ nhà' : 'Ghi chú của khách'} wide>{booking.note}</Item>}
        {booking.statusReason && <Item label="Lý do" wide>{booking.statusReason}</Item>}
      </dl>
      {canCancel(booking) && (
        <Button variant="secondary" className="mt-4 text-rose-700" disabled={busy} onClick={onCancel}>
          Hủy đơn
        </Button>
      )}
    </div>
  )
}
