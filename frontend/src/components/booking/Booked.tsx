import { Check, CircleCheck } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { cx } from '../../lib/cx'
import { formatDate, formatVnd, nightsBetween } from '../../lib/format'
import type { Booking, Homestay, Room } from '../../lib/types'
import type { Stay } from '../detail/stayUrl'
import { ctaLink } from './ctaLink'

function Step({ mark, markClass, current, children }: { mark: ReactNode; markClass: string; current?: boolean; children: ReactNode }) {
  return (
    <li className={cx('flex items-center gap-2', current ? 'font-semibold text-ink' : 'text-muted')}>
      <span aria-hidden className={cx('flex size-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold', markClass)}>
        {mark}
      </span>
      {children}
    </li>
  )
}

/** Trong lúc này mọi cú bấm bị bỏ qua: bấm đúp "Đặt phòng" thì cú thứ hai rơi đúng vào link của khung này. */
const IGNORE_CLICKS_MS = 700

type Props = { booking: Booking; room: Room; homestay: Homestay; stay: Stay; guests: number }

/** Hiện sau khi đặt xong: mã đơn, phòng đã đặt và các bước tiếp theo. */
export default function Booked({ booking, room, homestay, stay, guests }: Props) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => box.current?.focus(), []) // để điện thoại tự cuộn tới khung này
  const [clickable, setClickable] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setClickable(true), IGNORE_CLICKS_MS)
    return () => clearTimeout(timer)
  }, [])
  return (
    <div ref={box} tabIndex={-1} role="status" className="scroll-mt-40 space-y-4 focus:outline-none">
      <div className="text-center">
        <CircleCheck aria-hidden className="mx-auto size-12 text-emerald-600" strokeWidth={1.6} />
        <p className="mt-2 font-display text-xl font-bold text-navy-900">Đã gửi đơn</p>
        <p className="text-sm text-muted">
          Mã đơn <b className="select-all font-mono text-base text-navy-900">{booking.code}</b>
        </p>
      </div>
      <div className="rounded-xl bg-mist-100 px-4 py-3 text-sm">
        <p className="font-semibold text-ink">{room.name}</p>
        <p className="text-muted">
          {formatDate(stay.checkIn)} → {formatDate(stay.checkOut)}
        </p>
        <p className="mt-1 flex justify-between gap-2">
          <span className="text-muted">
            {nightsBetween(stay.checkIn, stay.checkOut)} đêm · {guests} khách
          </span>
          {booking.totalPrice ? <b className="text-navy-900">{formatVnd(booking.totalPrice)}</b> : null}
        </p>
      </div>
      <ol className="space-y-2 text-sm">
        <Step mark={<Check className="size-3" strokeWidth={3} />} markClass="bg-emerald-600 text-white">
          Đã gửi đơn
        </Step>
        <Step mark="2" markClass="bg-amber-100 text-amber-800" current>
          Chờ chủ nhà xác nhận
        </Step>
        <Step mark="3" markClass="bg-mist-100 text-navy-700">
          {`Nhận phòng từ ${homestay.checkInTime ?? '14:00'}, ${formatDate(stay.checkIn)}`}
        </Step>
      </ol>
      <div className="space-y-1.5">
        <Link to="/bookings" onClick={(e) => !clickable && e.preventDefault()} className={ctaLink}>
          Xem đơn của tôi
        </Link>
        <p className="text-center text-xs text-faint">Chưa trừ tiền · hủy miễn phí khi đơn còn chờ</p>
      </div>
    </div>
  )
}
