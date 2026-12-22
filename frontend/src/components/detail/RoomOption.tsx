import { BedDouble, Check, ChevronDown, Images, Maximize, Users } from 'lucide-react'
import { useState } from 'react'
import { AMENITY_ICONS } from '../../lib/amenityIcons'
import { cx } from '../../lib/cx'
import { AMENITY_LABELS, formatVnd, roomAmenityCodes, roomTypeLabel } from '../../lib/format'
import type { Room } from '../../lib/types'
import { useAvailability } from '../../lib/useAvailability'
import Lightbox from '../Lightbox'
import SafeImage from '../SafeImage'
import { Badge, Button } from '../ui'
import type { Stay } from './stayUrl'

/** The room's photo; with photos it is a button that opens them in the lightbox, with a count when there are several. */
function RoomPhoto({ room }: { room: Room }) {
  const [open, setOpen] = useState<number | null>(null)
  const urls = [...(room.images ?? [])].sort((a, b) => a.sortOrder - b.sortOrder).map((i) => i.url)
  if (urls.length === 0) return <SafeImage alt={room.name} className="w-28 shrink-0 sm:w-44" />
  return (
    <>
      <button type="button" aria-label={`Xem ảnh phòng ${room.name}`} onClick={() => setOpen(0)} className="group relative w-28 shrink-0 overflow-hidden sm:w-44">
        <SafeImage src={urls[0]} alt={room.name} className="h-full transition-transform duration-300 group-hover:scale-[1.03]" />
        {urls.length > 1 && (
          <span className="absolute bottom-2 left-2 flex items-center gap-1 rounded-full bg-navy-950/70 px-2 py-0.5 text-xs font-semibold text-white">
            <Images aria-hidden className="size-3.5" strokeWidth={1.8} />
            {urls.length}
          </span>
        )}
      </button>
      <Lightbox images={urls} name={room.name} index={open} onClose={() => setOpen(null)} />
    </>
  )
}

/** Why this room does not suit the stay; nothing when it does. */
function StayBadge({ room, stay }: { room: Room; stay: Stay }) {
  const availability = useAvailability(room.id, stay.checkIn, stay.checkOut)
  if (stay.guests && stay.guests > room.capacity) return <Badge tone="amber">Không đủ {stay.guests} khách</Badge>
  if (availability.data && !availability.data.data.available) return <Badge tone="rose">Đã kín ngày này</Badge>
  return null
}

/** A room to compare and choose: photo, size, amenity icons, prices; amenity names and description behind "Chi tiết". */
export default function RoomOption({ room, stay, selected, onPick }: { room: Room; stay: Stay; selected: boolean; onPick: () => void }) {
  const [details, setDetails] = useState(false)
  const amenities = roomAmenityCodes(room)
  return (
    <div
      id={`room-${room.id}`}
      data-testid={`room-${room.id}`}
      className={cx('overflow-hidden rounded-2xl border bg-white', selected ? 'border-ocean-500 ring-2 ring-ocean-500/20' : 'border-line')}
    >
      <div className="flex gap-3 sm:gap-4">
        <RoomPhoto room={room} />
        <div className="flex min-w-0 flex-1 flex-col gap-1.5 py-3 pr-3 sm:pr-4">
          <div className="flex flex-wrap items-start justify-between gap-x-2 gap-y-1">
            <h3 className="font-semibold text-ink">{room.name}</h3>
            <StayBadge room={room} stay={stay} />
          </div>
          <p className="flex flex-wrap items-center gap-x-3 text-sm text-muted">
            <span className="flex items-center gap-1">
              <Users aria-hidden className="size-4" strokeWidth={1.8} />
              {room.capacity} khách
            </span>
            {room.areaM2 ? (
              <span className="flex items-center gap-1">
                <Maximize aria-hidden className="size-4" strokeWidth={1.8} />
                {Number(room.areaM2)} m²
              </span>
            ) : null}
          </p>
          <p className="flex flex-wrap gap-2.5 text-navy-700">
            {amenities.map((a) => {
              const Icon = AMENITY_ICONS[a]
              return Icon ? (
                <span key={a} role="img" aria-label={AMENITY_LABELS[a]} title={AMENITY_LABELS[a]}>
                  <Icon aria-hidden className="size-4" strokeWidth={1.8} />
                </span>
              ) : null
            })}
          </p>
          <div className="mt-auto flex flex-wrap items-end justify-between gap-2 pt-1">
            <p>
              <span className="font-bold text-navy-900">{formatVnd(room.pricePerNight)}</span>
              <span className="text-xs text-muted"> / đêm</span>
              {room.weekendPrice ? <span className="block text-xs text-muted">{`T6, T7: ${formatVnd(room.weekendPrice)}`}</span> : null}
            </p>
            <div className="flex items-center gap-3">
              <button
                type="button"
                aria-expanded={details}
                onClick={() => setDetails((v) => !v)}
                className="flex items-center gap-0.5 whitespace-nowrap py-2 text-sm font-medium text-muted hover:text-navy-900"
              >
                Chi tiết
                <ChevronDown aria-hidden className={cx('size-4 transition-transform', details && 'rotate-180')} strokeWidth={1.8} />
              </button>
              {selected ? (
                <span className="flex items-center gap-1 whitespace-nowrap py-2 text-sm font-semibold text-ocean-500">
                  <Check aria-hidden className="size-4" strokeWidth={1.8} /> Đang chọn
                </span>
              ) : (
                <Button variant="secondary" className="whitespace-nowrap" onClick={onPick}>
                  Chọn phòng
                </Button>
              )}
            </div>
          </div>
        </div>
      </div>
      {details && (
        <div className="space-y-2 border-t border-line p-4 text-sm">
          <div className="flex flex-wrap gap-1">
            <Badge tone="sky">
              <BedDouble aria-hidden className="size-3.5" strokeWidth={1.8} />
              {roomTypeLabel(room.roomType)}
            </Badge>
            {amenities.map((a) => (
              <Badge key={a}>{AMENITY_LABELS[a] ?? a}</Badge>
            ))}
          </div>
          <p className="leading-relaxed text-muted">{room.description}</p>
        </div>
      )}
    </div>
  )
}
