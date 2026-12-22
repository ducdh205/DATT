import { formatVnd } from '../../lib/format'
import { weekendNights } from '../../lib/stay'
import type { Availability, Room } from '../../lib/types'
import type { Stay } from '../detail/stayUrl'

function PriceLine({ label, amount }: { label: string; amount: number }) {
  return (
    <p className="flex justify-between text-muted">
      <span>{label}</span>
      <span>{formatVnd(amount)}</span>
    </p>
  )
}

/** Tiền từng loại đêm và tổng. Tổng tiền lấy từ server, trình duyệt chỉ tách ra cho dễ hiểu. */
export default function PriceBreakdown({ room, stay, quote }: { room: Room; stay: Stay; quote: Availability }) {
  const { pricePerNight, weekendPrice } = room
  const weekend = weekendPrice ? weekendNights(stay.checkIn, stay.checkOut) : 0
  const weekdays = quote.nights - weekend
  return (
    <div className="space-y-1 text-sm">
      {weekdays > 0 && <PriceLine label={`${formatVnd(pricePerNight)} × ${weekdays} đêm`} amount={pricePerNight * weekdays} />}
      {weekendPrice && weekend > 0 && <PriceLine label={`${formatVnd(weekendPrice)} × ${weekend} đêm cuối tuần`} amount={weekendPrice * weekend} />}
      <p className="flex justify-between border-t border-line pt-2 text-base font-bold text-navy-900">
        <span>{`Tổng · ${quote.nights} đêm`}</span>
        <span>{formatVnd(quote.totalPrice)}</span>
      </p>
    </div>
  )
}
