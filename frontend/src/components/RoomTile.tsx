import { Star } from 'lucide-react'
import { Link } from 'react-router-dom'
import { formatRating, formatVnd } from '../lib/format'
import type { RoomSearchItem } from '../lib/types'
import SafeImage from './SafeImage'

/** A search result in three lines: room name, homestay · place · guests, price. Rating sits on the photo. */
export default function RoomTile({ room, href }: { room: RoomSearchItem; href: string }) {
  const hasRating = room.rating != null && (room.reviewCount ?? 0) > 0
  return (
    <Link to={href} className="group block transition-transform duration-300 hover:-translate-y-0.5">
      <div className="relative">
        <SafeImage
          src={room.coverImage}
          alt={room.name}
          className="aspect-[4/3] rounded-2xl [&_img]:transition-transform [&_img]:duration-300 group-hover:[&_img]:scale-[1.03]"
        />
        <span
          data-testid="rating-badge"
          className="absolute left-3 top-3 flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-1 text-xs font-bold text-navy-900 shadow-sm"
        >
          <Star aria-hidden className="size-3.5 fill-ocean-500 text-ocean-500" strokeWidth={1.8} />
          {hasRating ? formatRating(room.rating!) : 'Mới'}
        </span>
      </div>
      <div className="mt-3 space-y-0.5">
        <h3 className="line-clamp-1 font-semibold text-ink group-hover:text-ocean-500">{room.name}</h3>
        <p className="truncate text-sm text-muted">
          {room.homestay.name} · {room.homestay.province} · tối đa {room.capacity} khách
        </p>
        <p className="pt-1 text-ink">
          <span className="font-bold text-navy-900">{formatVnd(room.pricePerNight)}</span> <span className="text-sm text-muted">/ đêm</span>
          {room.totalPrice != null && <span className="text-sm text-muted"> {`· tổng ${formatVnd(room.totalPrice)}`}</span>}
        </p>
      </div>
    </Link>
  )
}
