import { CalendarCheck, ChevronRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { NewBooking } from './types'

/** Đơn Đức vừa đặt giúp: mã đơn, ai phải làm bước tiếp theo, và lối vào trang Đơn của tôi. */
export default function BookingLink({ booking }: { booking: NewBooking }) {
  return (
    <Link to="/bookings" className="mt-2 flex items-center gap-3 rounded-xl border border-line bg-white p-3 text-sm hover:border-mist-300 hover:shadow-md">
      <CalendarCheck aria-hidden className="size-5 shrink-0 text-ocean-500" strokeWidth={1.8} />
      <span className="flex-1">
        <span className="block font-semibold text-navy-900">Đơn {booking.code}</span>
        <span className="block text-xs text-muted">Đang chờ chủ nhà xác nhận · Xem đơn của tôi</span>
      </span>
      <ChevronRight aria-hidden className="size-4 shrink-0 text-faint" strokeWidth={1.8} />
    </Link>
  )
}
