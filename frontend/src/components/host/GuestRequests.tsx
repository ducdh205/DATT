import { Link } from 'react-router-dom'
import type { Booking } from '../../lib/types'
import { Badge } from '../ui'

/** Khách của đơn này đang chờ chủ nhà trả lời: bấm vào để sang trang duyệt. */
export default function GuestRequests({ booking }: { booking: Booking }) {
  const labels: string[] = []
  if (booking.cancelRequested) labels.push('Khách xin hủy')
  if (booking.dateChangeRequest) labels.push('Khách xin đổi ngày')
  return labels.map((label) => (
    <Link key={label} to="/host/approvals" className="hover:underline">
      <Badge tone="amber">{label}</Badge>
    </Link>
  ))
}
