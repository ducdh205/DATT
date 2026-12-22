import { MapPin, Star, Users } from 'lucide-react'
import { Link } from 'react-router-dom'
import { formatRating, formatVnd, reviewedRating } from '../lib/format'
import type { RoomSearchItem } from '../lib/types'
import SafeImage from './SafeImage'

/**
 * A search result: photo with rating, room name, homestay, place and guests as icons, then the price.
 * With dates the stay total leads (it already includes weekend prices), otherwise the nightly price.
 */
export default function RoomTile({ room, href }: { room: RoomSearchItem; href: string }) {
  const rating = reviewedRating(room)
  const place = room.homestay.district ? `${room.homestay.district}, ${room.homestay.province}` : room.homestay.province
  const hasStay = room.totalPrice != null && !!room.nights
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
          {rating != null ? formatRating(rating) : 'Mới'}
          {rating != null && <span className="font-medium text-muted">({room.reviewCount})</span>}
        </span>
      </div>
      <div className="mt-3 space-y-1">
        <h3 className="line-clamp-1 font-semibold text-ink group-hover:text-ocean-500">{room.name}</h3>
        <p className="truncate text-sm text-muted">{room.homestay.name}</p>
        <p className="flex items-center gap-3 text-sm text-muted">
          <span className="flex min-w-0 items-center gap-1">
            <MapPin aria-hidden className="size-3.5 shrink-0" strokeWidth={1.8} />
            <span className="truncate">{place}</span>
          </span>
          <span className="flex shrink-0 items-center gap-1" title={`Tối đa ${room.capacity} khách`}>
            <Users aria-hidden className="size-3.5" strokeWidth={1.8} />
            {room.capacity} khách
          </span>
        </p>
        <p className="pt-0.5 text-ink">
          {hasStay ? (
            <>
              <span className="font-bold text-navy-900">{formatVnd(room.totalPrice)}</span>{' '}
              <span className="text-sm text-muted">{`/ ${room.nights} đêm`}</span>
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
