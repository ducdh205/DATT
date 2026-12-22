import { Phone } from 'lucide-react'
import type { MyBooking } from './myBooking'

/** Số điện thoại chủ nhà (chỉ có sau khi chủ nhà nhận đơn) và ghi chú khách đã gửi lúc đặt. */
export default function BookingContact({ booking }: { booking: MyBooking }) {
  const { host, note } = booking
  return (
    <>
      {host?.phone && (
        <a href={`tel:${host.phone}`} className="flex w-fit items-center gap-1 text-sm font-medium text-ocean-500 hover:underline">
          <Phone aria-hidden className="size-4 shrink-0" strokeWidth={1.8} />
          {host.name} · {host.phone}
        </a>
      )}
      {note && <p className="break-words text-sm text-muted">Ghi chú của bạn: {note}</p>}
    </>
  )
}
