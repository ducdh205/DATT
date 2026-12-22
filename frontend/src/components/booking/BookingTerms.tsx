import { Clock, ShieldCheck, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { formatDate, todayVn } from '../../lib/format'
import { freeCancelUntil } from '../../lib/stay'
import type { Homestay } from '../../lib/types'

function InfoLine({ icon: Icon, children }: { icon: LucideIcon; children: ReactNode }) {
  return (
    <li className="flex items-center gap-2">
      <Icon aria-hidden className="size-4 shrink-0 text-navy-700" strokeWidth={1.8} />
      {children}
    </li>
  )
}

/** Hạn hủy miễn phí và giờ nhận, trả phòng. `checkIn` là null khi ngày đang chọn không hợp lệ. */
export default function BookingTerms({ homestay, checkIn }: { homestay: Homestay; checkIn: string | null }) {
  return (
    <ul className="space-y-1.5 border-t border-line pt-3 text-xs text-muted">
      {checkIn && (
        <InfoLine icon={ShieldCheck}>
          <CancelTerm lastFreeDay={freeCancelUntil(homestay.cancellationPolicy, checkIn)} />
        </InfoLine>
      )}
      <InfoLine icon={Clock}>{`Nhận từ ${homestay.checkInTime ?? '14:00'} · Trả trước ${homestay.checkOutTime ?? '12:00'}`}</InfoLine>
    </ul>
  )
}

function CancelTerm({ lastFreeDay }: { lastFreeDay: string | null }) {
  if (!lastFreeDay || lastFreeDay < todayVn()) return 'Sát ngày: đơn đã xác nhận cần chủ nhà duyệt hủy'
  return (
    <span>
      Hủy miễn phí đến hết <b className="text-ink">{formatDate(lastFreeDay)}</b>
    </span>
  )
}
