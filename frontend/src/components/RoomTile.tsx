import { MapPin, Star, Users } from 'lucide-react'
import { Link } from 'react-router-dom'
import { AMENITY_ICONS } from '../lib/amenityIcons'
import { AMENITY_LABELS, formatRating, formatVnd, reviewedRating } from '../lib/format'
import type { AmenityCode, RoomSearchItem } from '../lib/types'
import SafeImage from './SafeImage'

const MAX_ICONS = 4

/** The first amenities as icons (names on hover and for screen readers), then "+2" for the rest. */
function AmenityIcons({ codes }: { codes: AmenityCode[] }) {
  if (codes.length === 0) return null
  const names = codes.map((c) => AMENITY_LABELS[c] ?? c).join(', ')
  return (
    <span role="img" aria-label={`Tiện ích: ${names}`} title={names} className="flex shrink-0 items-center gap-2 text-ocean-500">
      {codes.slice(0, MAX_ICONS).map((c) => {
        const Icon = AMENITY_ICONS[c]
        return Icon && <Icon key={c} aria-hidden className="size-4" strokeWidth={1.8} />
      })}
      {codes.length > MAX_ICONS && <span className="text-xs font-medium text-muted">+{codes.length - MAX_ICONS}</span>}
    </span>
  )
}

/**
 * A search result: photo with rating, room name, homestay, place and guests as icons, then the price and amenity icons.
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
        <div className="flex items-center justify-between gap-3 pt-0.5">
          <p>
            <span className="font-bold text-navy-900">{formatVnd(hasStay ? room.totalPrice : room.pricePerNight)}</span>{' '}
            <span className="text-sm text-muted">{hasStay ? `/ ${room.nights} đêm` : '/ đêm'}</span>
          </p>
          <AmenityIcons codes={room.amenities} />
        </div>
      </div>
    </Link>
  )
}
