import { MessageSquareText, Phone } from 'lucide-react'
import { Link } from 'react-router-dom'
import { STATUS_LABELS, formatDate, formatTime, formatVnd } from '../../lib/format'
import type { ApprovalRequest } from '../../lib/types'
import { Badge, Button, Card } from '../ui'
import HomestayReview from './HomestayReview'

const TYPES: Record<ApprovalRequest['type'], { label: string; tone: 'amber' | 'sky'; approve: string }> = {
  late_cancellation: { label: 'Hủy muộn', tone: 'amber', approve: 'Đồng ý hủy' },
  date_change: { label: 'Đổi ngày', tone: 'amber', approve: 'Đồng ý đổi ngày' },
  homestay_publish: { label: 'Đăng homestay', tone: 'sky', approve: 'Duyệt' },
}

type Stay = { checkIn: string; checkOut: string; numGuests: number; totalPrice: number }

const stayText = (stay: Stay) =>
  `${formatDate(stay.checkIn)} → ${formatDate(stay.checkOut)} · ${stay.numGuests} khách · ${formatVnd(stay.totalPrice)}`

type Props = { request: ApprovalRequest; bookingPath: string; canDecide: boolean; busy: boolean; onApprove: () => void; onReject: () => void }

/** Một yêu cầu: ai gửi, xin gì, đủ thông tin để quyết định, và hai nút trả lời. `bookingPath`: địa chỉ mở đơn, thêm mã đơn vào cuối. */
export default function ApprovalRow({ request, bookingPath, canDecide, busy, onApprove, onReject }: Props) {
  const type = TYPES[request.type]
  const { booking, homestay, payload } = request
  return (
    <Card>
      <div data-testid="approval-row" className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 max-w-3xl space-y-1 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-base font-semibold text-navy-900">{request.requester?.name ?? `#${request.requestedBy}`}</span>
            <Badge tone={type.tone}>{type.label}</Badge>
            {request.requester?.phone && (
              <a href={`tel:${request.requester.phone}`} className="inline-flex items-center gap-1 font-medium text-ocean-500">
                <Phone aria-hidden className="size-3.5" />
                {request.requester.phone}
              </a>
            )}
          </div>
          {booking && request.type === 'late_cancellation' && (
            <p className="font-medium text-ink">
              {stayText(booking)}
              <span className="font-normal text-muted"> · đơn {STATUS_LABELS[booking.status].toLowerCase()}</span>
            </p>
          )}
          {/* Đã duyệt thì đơn đã mang ngày mới, không còn ngày cũ để so. */}
          {booking && request.type === 'date_change' && request.status !== 'approved' && (
            <p className="text-muted">Đang đặt: {stayText(booking)}</p>
          )}
          {request.type === 'date_change' && <p className="font-medium text-ink">Xin đổi sang: {stayText(payload as Stay)}</p>}
          <p className="text-muted">{[booking?.room?.name, homestay?.name].filter(Boolean).join(' · ')}</p>
          {homestay && 'rooms' in homestay && <HomestayReview homestay={homestay} />}
          {payload.reason && (
            <p className="flex items-start gap-1.5 text-ink">
              <MessageSquareText aria-hidden className="mt-0.5 size-4 shrink-0 text-ocean-500" />
              <span className="min-w-0 [overflow-wrap:anywhere]">{payload.reason}</span>
            </p>
          )}
          {request.decisionReason && <p className="text-muted">Lý do quyết định: {request.decisionReason}</p>}
          <p className="text-xs text-faint">
            {booking && (
              <Link to={bookingPath + booking.code} className="font-mono font-semibold text-ocean-500 hover:underline">
                {booking.code}
              </Link>
            )}
            {booking && ' · '}gửi {formatTime(request.createdAt)}
          </p>
        </div>
        {request.status === 'pending' && !canDecide && <Badge tone="amber">Chờ quản trị viên duyệt</Badge>}
        {request.status === 'pending' && canDecide && (
          <div className="flex gap-2">
            <Button disabled={busy} onClick={onApprove}>
              {type.approve}
            </Button>
            <Button variant="secondary" disabled={busy} onClick={onReject}>
              Từ chối
            </Button>
          </div>
        )}
      </div>
    </Card>
  )
}
