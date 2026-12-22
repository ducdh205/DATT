import { formatVnd } from '../../lib/format'
import { nightRate } from '../../lib/stay'
import type { Room } from '../../lib/types'
import type { Stay } from '../detail/stayUrl'

/** Giá một đêm của những ngày đang chọn: "900.000đ / đêm cuối tuần", "Từ 650.000đ / đêm". */
export default function NightPrice({ room, stay, amountClass, unitClass }: { room: Room; stay: Stay; amountClass: string; unitClass: string }) {
  const { amount, varies, weekend } = nightRate(room, stay.checkIn, stay.checkOut)
  return (
    <p>
      {varies && <span className={unitClass}>Từ </span>}
      <span className={amountClass}>{formatVnd(amount)}</span>
      <span className={unitClass}>{weekend ? ' / đêm cuối tuần' : ' / đêm'}</span>
    </p>
  )
}
