import { Star } from 'lucide-react'
import { Link } from 'react-router-dom'
import SafeImage from '../components/SafeImage'
import { formatRating, formatVnd } from '../lib/format'
import type { RoomCardData } from './types'

/** A room in Đức's reply: photo, name, rating and price. */
export default function RoomCard({ room }: { room: RoomCardData }) {
  return (
    <Link
      to={`/homestays/${room.homestay.id}#room-${room.id}`}
      className="block overflow-hidden rounded-xl border border-line bg-white text-left transition-shadow hover:border-mist-300 hover:shadow-md"
    >
      <SafeImage src={room.coverImage} alt={room.name} className="h-16" />
      <div className="space-y-0.5 p-2">
        <p className="truncate text-xs font-semibold text-ink">{room.name}</p>
        <p className="flex items-center gap-1 truncate text-[11px] text-muted">
          {room.homestay.province}
          <span aria-hidden>·</span>
          <Star aria-hidden className="size-3 fill-ocean-500 text-ocean-500" strokeWidth={1.8} />
          {room.rating != null ? formatRating(room.rating) : 'Mới'}
        </p>
        <p className="text-xs font-bold text-navy-900">
          {room.totalPrice != null ? `${formatVnd(room.totalPrice)} / ${room.nights} đêm` : `${formatVnd(room.pricePerNight)} / đêm`}
        </p>
      </div>
    </Link>
  )
}
