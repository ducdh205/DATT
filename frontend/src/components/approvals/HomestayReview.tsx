import { ExternalLink } from 'lucide-react'
import { Link } from 'react-router-dom'
import { POLICY_LABELS, formatVnd } from '../../lib/format'
import type { HomestayToReview } from '../../lib/types'
import SafeImage from '../SafeImage'
import { Badge } from '../ui'

/** Những gì khách sẽ thấy nếu homestay được đăng, để admin xem trước khi duyệt. */
export default function HomestayReview({ homestay }: { homestay: HomestayToReview }) {
  const { rooms } = homestay
  const withoutPhoto = rooms.filter((room) => !room.coverImage).length
  return (
    <div className="mt-2 space-y-2 rounded-xl bg-canvas p-3">
      <p className="font-medium text-ink">{[homestay.address, homestay.district, homestay.province].filter(Boolean).join(', ')}</p>
      <p className="line-clamp-4 whitespace-pre-line text-ink">{homestay.description}</p>
      <p className="line-clamp-3 whitespace-pre-line text-muted">Nội quy: {homestay.houseRules}</p>
      <p className="text-muted">Chính sách hủy: {POLICY_LABELS[homestay.cancellationPolicy]}</p>
      <div className="flex flex-wrap gap-2">
        {rooms.length === 0 && <Badge tone="rose">Chưa có phòng nào</Badge>}
        {withoutPhoto > 0 && <Badge tone="rose">{withoutPhoto} phòng chưa có ảnh</Badge>}
      </div>
      <ul className="grid gap-2 sm:grid-cols-2">
        {rooms.map((room) => (
          <li key={room.id} className="flex items-center gap-2">
            <SafeImage src={room.coverImage} alt={room.name} className="h-12 w-16 shrink-0 rounded-lg" />
            <span>
              {room.name} · {room.capacity} khách · {formatVnd(room.pricePerNight)}
            </span>
          </li>
        ))}
      </ul>
      <Link to={`/homestays/${homestay.id}`} target="_blank" className="inline-flex items-center gap-1 font-semibold text-ocean-500 hover:underline">
        Xem trang homestay
        <ExternalLink aria-hidden className="size-3.5" />
      </Link>
    </div>
  )
}
