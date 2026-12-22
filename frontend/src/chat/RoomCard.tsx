import { Star, Users } from 'lucide-react'
import { Link } from 'react-router-dom'
import SafeImage from '../components/SafeImage'
import { formatRating, formatVnd } from '../lib/format'
import { stayQuery } from '../components/detail/stayUrl'
import type { AskedStay, RoomCardData } from './types'

/** A room in Đức's reply: photo, name, place, rating, guests and price. */
export default function RoomCard({ room, stay }: { room: RoomCardData; stay?: AskedStay }) {
  // The price for the searched dates when known (one night reads "/ đêm"), else the base nightly price.
  const price = room.totalPrice ?? room.pricePerNight
  const nights = room.totalPrice != null ? (room.nights ?? 1) : 1
  // Mang theo ngày đã hỏi, để trang phòng tính đúng giá đang ghi trên thẻ.
  const query = stay?.checkIn && stay.checkOut ? stayQuery({ checkIn: stay.checkIn, checkOut: stay.checkOut, guests: stay.guests ?? undefined }) : ''
  return (
    <Link
      to={`/homestays/${room.homestay.id}${query}#room-${room.id}`}
      title={`${room.name} · ${room.homestay.name}`}
      className="flex flex-col overflow-hidden rounded-xl border border-line bg-white text-left transition hover:-translate-y-px hover:border-mist-300 hover:shadow-md"
    >
      <SafeImage src={room.coverImage} alt={room.name} className="h-20" />
      <div className="flex flex-1 flex-col gap-1 p-2">
        <p className="line-clamp-2 text-xs font-semibold leading-snug text-ink">{room.name}</p>
        <p className="flex items-center gap-1 truncate text-[11px] text-muted">
          <span className="truncate">{room.homestay.province}</span>
          <span aria-hidden>·</span>
          <Star aria-hidden className="size-3 shrink-0 fill-ocean-500 text-ocean-500" strokeWidth={1.8} />
          {room.rating != null ? formatRating(room.rating) : 'Mới'}
          <span aria-hidden>·</span>
          <Users aria-hidden className="size-3 shrink-0" strokeWidth={1.8} />
          <span aria-label={`tối đa ${room.capacity} khách`}>{room.capacity}</span>
        </p>
        <p className="mt-auto text-xs font-bold text-navy-900">
          {formatVnd(price)}
          <span className="font-normal text-muted">{nights > 1 ? ` / ${nights} đêm` : ' / đêm'}</span>
        </p>
      </div>
    </Link>
  )
}
