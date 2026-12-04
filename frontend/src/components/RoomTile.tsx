import { MapPin, Star, Users } from 'lucide-react'
import { Link } from 'react-router-dom'
import { AMENITY_LABELS, formatRating, formatVnd } from '../lib/format'
import type { RoomSearchItem } from '../lib/types'
import SafeImage from './SafeImage'

/** A search result: photo first, then place, rating, guests and price. */
export default function RoomTile({ room, href }: { room: RoomSearchItem; href: string }) {
  const hasRating = room.rating != null && (room.reviewCount ?? 0) > 0
  return (
    <Link to={href} className="group block">
      <SafeImage src={room.coverImage} alt={room.name} className="aspect-[4/3] rounded-2xl transition-transform duration-300 group-hover:scale-[1.02]" />
      <div className="mt-3 space-y-1">
        <div className="flex items-center justify-between gap-2 text-sm">
          <span className="flex min-w-0 items-center gap-1 text-muted">
            <MapPin aria-hidden className="size-3.5 shrink-0" strokeWidth={1.8} />
            <span className="truncate">
              {room.homestay.province}
              {room.homestay.district ? ` · ${room.homestay.district}` : ''}
            </span>
          </span>
          <span className="flex shrink-0 items-center gap-1 text-ink">
            <Star aria-hidden className="size-3.5 fill-ocean-500 text-ocean-500" strokeWidth={1.8} />
            {hasRating ? (
              <>
                <span className="font-semibold">{formatRating(room.rating!)}</span>
                <span className="text-faint">({room.reviewCount} đánh giá)</span>
              </>
            ) : (
              <span className="font-semibold">Mới</span>
            )}
          </span>
        </div>
        <h2 className="line-clamp-1 font-semibold text-ink group-hover:text-ocean-500">{room.name}</h2>
        <p className="line-clamp-1 text-sm text-muted">{room.homestay.name}</p>
        <p className="flex items-center gap-1 text-xs text-faint">
          <Users aria-hidden className="size-3.5" strokeWidth={1.8} />
          tối đa {room.capacity} khách
          {room.amenities.length > 0 && <span className="truncate">· {room.amenities.slice(0, 3).map((a) => AMENITY_LABELS[a] ?? a).join(' · ')}</span>}
        </p>
        <p className="pt-1 text-ink">
          {room.totalPrice != null ? (
            <>
              <span className="font-bold text-navy-900">{formatVnd(room.totalPrice)}</span> <span className="text-sm text-muted">/ {room.nights} đêm</span>
            </>
          ) : (
            <>
              <span className="font-bold text-navy-900">{formatVnd(room.pricePerNight)}</span> <span className="text-sm text-muted">/ đêm</span>
            </>
          )}
        </p>
      </div>
    </Link>
  )
}
