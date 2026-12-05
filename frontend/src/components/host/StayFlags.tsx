import type { StayFlags as Flags } from '../../lib/types'
import { Badge } from '../ui'

/** Display-only warnings from the host desk: guest not arrived yet / past check-out time. */
export default function StayFlags({ flags }: { flags?: Flags }) {
  if (!flags?.lateArrival && !flags?.overdueCheckout) return null
  return (
    <span className="inline-flex gap-1">
      {flags.lateArrival && <Badge tone="amber">Chưa đến</Badge>}
      {flags.overdueCheckout && <Badge tone="rose">Quá giờ trả</Badge>}
    </span>
  )
}
