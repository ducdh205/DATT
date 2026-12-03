import { Link } from 'react-router-dom'
import { AMENITY_LABELS, formatVnd } from '../lib/format'
import type { RoomCardData } from './types'

export default function RoomCard({ room }: { room: RoomCardData }) {
  return (
    <Link
      to={`/homestays/${room.homestay.id}#room-${room.id}`}
      className="block rounded-lg border border-slate-200 bg-white p-3 text-left transition-shadow hover:border-teal-300 hover:shadow"
    >
      <p className="text-[11px] uppercase tracking-wide text-slate-500">{room.homestay.province}</p>
      <p className="text-sm font-semibold text-slate-900">{room.name}</p>
      <p className="text-xs text-slate-600">
        {room.homestay.name} · tối đa {room.capacity} khách
      </p>
      {room.amenities?.length > 0 && (
        <p className="mt-1 truncate text-[11px] text-slate-500">{room.amenities.slice(0, 4).map((a) => AMENITY_LABELS[a] ?? a).join(' · ')}</p>
      )}
      <p className="mt-1 text-sm font-semibold text-teal-800">
        {room.totalPrice != null ? `${formatVnd(room.totalPrice)} / ${room.nights} đêm` : `${formatVnd(room.pricePerNight)} / đêm`}
      </p>
    </Link>
  )
}
