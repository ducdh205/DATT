import { useQuery } from '@tanstack/react-query'
import { BedDouble, CalendarClock, Check, ChevronDown, Maximize, MapPin, ScrollText, ShieldCheck, Star, Users } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useLocation, useParams, useSearchParams } from 'react-router-dom'
import BookingPanel from '../components/BookingPanel'
import Gallery from '../components/Gallery'
import SafeImage from '../components/SafeImage'
import { Alert, Badge, Button, Card } from '../components/ui'
import { AMENITY_ICONS } from '../lib/amenityIcons'
import { apiFetch, errorMessage } from '../lib/api'
import { cx } from '../lib/cx'
import { AMENITY_LABELS, POLICY_LABELS, formatRating, formatVnd, roomAmenityCodes } from '../lib/format'
import { galleryImages } from '../lib/gallery'
import type { AmenityCode, Homestay, Room } from '../lib/types'

const INTRO_CLAMP = 240

function InfoBlock({ icon: Icon, title, children }: { icon: typeof ScrollText; title: string; children: ReactNode }) {
  return (
    <div className="flex gap-3">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-mist-100 text-navy-900">
        <Icon aria-hidden className="size-5" strokeWidth={1.8} />
      </span>
      <div>
        <h3 className="font-semibold text-ink">{title}</h3>
        <div className="text-sm leading-relaxed text-muted">{children}</div>
      </div>
    </div>
  )
}

/** The homestay's description, clamped to ~3 lines with "Xem thêm" when it is long. */
function Intro({ text }: { text: string }) {
  const [open, setOpen] = useState(false)
  const long = text.length > INTRO_CLAMP
  return (
    <section>
      <h2 className="mb-2 font-display text-2xl text-navy-900">Giới thiệu</h2>
      <p className={cx('whitespace-pre-line leading-relaxed text-ink', long && !open && 'line-clamp-3')}>{text}</p>
      {long && (
        <button type="button" onClick={() => setOpen((v) => !v)} className="mt-1 text-sm font-semibold text-ocean-500 hover:underline">
          {open ? 'Thu gọn' : 'Xem thêm'}
        </button>
      )}
    </section>
  )
}

/** A room to choose: photo, name, guests, price; type, size, amenities and description behind "Chi tiết". */
function RoomOption({ room, selected, onPick }: { room: Room; selected: boolean; onPick: () => void }) {
  const [details, setDetails] = useState(false)
  const cover = [...(room.images ?? [])].sort((a, b) => a.sortOrder - b.sortOrder)[0]?.url
  return (
    <div
      id={`room-${room.id}`}
      data-testid={`room-${room.id}`}
      className={cx('overflow-hidden rounded-2xl border bg-white', selected ? 'border-ocean-500 ring-2 ring-ocean-500/20' : 'border-line')}
    >
      <div className="flex gap-4">
        <SafeImage src={cover} alt={room.name} className="w-28 shrink-0 sm:w-40" />
        <div className="flex flex-1 flex-col gap-1 py-3 pr-4">
          <h3 className="font-semibold text-ink">{room.name}</h3>
          <p className="flex items-center gap-1 text-sm text-muted">
            <Users aria-hidden className="size-4" strokeWidth={1.8} />
            tối đa {room.capacity} khách
          </p>
          <div className="mt-auto flex flex-wrap items-end justify-between gap-2 pt-1">
            <p>
              <span className="font-bold text-navy-900">{formatVnd(room.pricePerNight)}</span>
              <span className="text-xs text-muted"> / đêm</span>
            </p>
            <div className="flex items-center gap-3">
              <button
                type="button"
                aria-expanded={details}
                onClick={() => setDetails((v) => !v)}
                className="flex items-center gap-0.5 text-sm font-medium text-muted hover:text-navy-900"
              >
                Chi tiết
                <ChevronDown aria-hidden className={cx('size-4 transition-transform', details && 'rotate-180')} strokeWidth={1.8} />
              </button>
              {selected ? (
                <span className="flex items-center gap-1 text-sm font-semibold text-ocean-500">
                  <Check aria-hidden className="size-4" strokeWidth={1.8} /> Đang chọn
                </span>
              ) : (
                <Button variant="secondary" onClick={onPick}>
                  Chọn phòng này
                </Button>
              )}
            </div>
          </div>
        </div>
      </div>
      {details && (
        <div className="space-y-2 border-t border-line p-4 text-sm">
          <p className="flex flex-wrap gap-3 text-muted">
            <span className="flex items-center gap-1">
              <BedDouble aria-hidden className="size-4" strokeWidth={1.8} />
              {room.roomType}
            </span>
            {room.areaM2 ? (
              <span className="flex items-center gap-1">
                <Maximize aria-hidden className="size-4" strokeWidth={1.8} />
                {Number(room.areaM2)} m²
              </span>
            ) : null}
            {room.weekendPrice ? <span>{`Cuối tuần ${formatVnd(room.weekendPrice)}/đêm`}</span> : null}
          </p>
          <div className="flex flex-wrap gap-1">
            {roomAmenityCodes(room).map((a) => (
              <Badge key={a}>{AMENITY_LABELS[a] ?? a}</Badge>
            ))}
          </div>
          <p className="leading-relaxed text-muted">{room.description}</p>
        </div>
      )}
    </div>
  )
}

export default function HomestayDetailPage() {
  const { id } = useParams()
  const [params] = useSearchParams()
  const { hash } = useLocation()
  const [picked, setPicked] = useState<number | null>(null)
  // Dates live here (seeded from the URL) so switching rooms, which remounts the booking panel, keeps them.
  const [stay, setStay] = useState({ checkIn: params.get('checkIn') ?? undefined, checkOut: params.get('checkOut') ?? undefined })
  const homestay = useQuery({ queryKey: ['homestay', id], queryFn: () => apiFetch<Homestay>(`/homestays/${id}`) })

  if (homestay.isLoading) return <p className="text-muted">Đang tải...</p>
  if (homestay.isError) return <Alert>{errorMessage(homestay.error)}</Alert>
  const h = homestay.data!.data
  const rooms = (h.rooms ?? []).filter((r) => r.status === 'active')
  const fromLink = Number(hash.match(/^#room-(\d+)$/)?.[1])
  const selected = rooms.find((r) => r.id === (picked ?? fromLink)) ?? rooms[0]
  const keyAmenities = [...new Set(rooms.flatMap((r) => roomAmenityCodes(r)))].slice(0, 6) as AmenityCode[]

  return (
    <div className="space-y-8">
      <div className="space-y-2">
        <h1 className="font-display text-3xl text-navy-900 sm:text-4xl">{h.name}</h1>
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
          <span className="flex items-center gap-1">
            <Star aria-hidden className="size-4 fill-ocean-500 text-ocean-500" strokeWidth={1.8} />
            {h.rating != null && (h.reviewCount ?? 0) > 0 ? (
              <>
                <b className="text-ink">{formatRating(h.rating)}</b> ({h.reviewCount} đánh giá)
              </>
            ) : (
              <b className="text-ink">Mới</b>
            )}
          </span>
          <span className="flex items-center gap-1">
            <MapPin aria-hidden className="size-4" strokeWidth={1.8} />
            {h.province}
            {h.district ? ` · ${h.district}` : ''}
          </span>
        </p>
      </div>

      <Gallery images={galleryImages(rooms)} name={h.name} />

      <div className="grid gap-8 lg:grid-cols-3">
        <div className="space-y-8 lg:col-span-2">
          {keyAmenities.length > 0 && (
            <ul aria-label="Tiện ích chính" className="flex flex-wrap gap-x-6 gap-y-3 border-b border-line pb-6">
              {keyAmenities.map((a) => {
                const Icon = AMENITY_ICONS[a]
                return (
                  <li key={a} className="flex items-center gap-2 text-sm text-ink">
                    {Icon && <Icon aria-hidden className="size-5 text-navy-700" strokeWidth={1.8} />}
                    {AMENITY_LABELS[a] ?? a}
                  </li>
                )
              })}
            </ul>
          )}

          <Intro text={h.description} />

          <section className="space-y-3">
            <h2 className="font-display text-2xl text-navy-900">Chọn phòng ({rooms.length})</h2>
            {rooms.map((r) => (
              <RoomOption key={r.id} room={r} selected={selected?.id === r.id} onPick={() => setPicked(r.id)} />
            ))}
          </section>

          <details className="group rounded-2xl border border-line bg-white">
            <summary className="flex cursor-pointer list-none items-center justify-between px-5 py-4 font-display text-xl text-navy-900">
              <span>Nội quy & chính sách</span>
              <ChevronDown aria-hidden className="size-5 transition-transform group-open:rotate-180" strokeWidth={1.8} />
            </summary>
            <div className="grid gap-5 border-t border-line p-5 sm:grid-cols-2">
              <InfoBlock icon={CalendarClock} title="Giờ nhận/trả phòng">
                Nhận phòng từ {h.checkInTime ?? '14:00'}, trả phòng trước {h.checkOutTime ?? '12:00'}
              </InfoBlock>
              <InfoBlock icon={ShieldCheck} title="Chính sách hủy">
                {POLICY_LABELS[h.cancellationPolicy] ?? h.cancellationPolicy}
              </InfoBlock>
              <div className="sm:col-span-2">
                <InfoBlock icon={ScrollText} title="Nội quy">
                  <p className="whitespace-pre-line">{h.houseRules}</p>
                </InfoBlock>
              </div>
            </div>
          </details>

          <section>
            <h2 className="mb-2 font-display text-2xl text-navy-900">Vị trí</h2>
            <p className="flex items-center gap-2 text-ink">
              <MapPin aria-hidden className="size-4 text-navy-700" strokeWidth={1.8} />
              {[h.address, h.district, h.province].filter(Boolean).join(', ')}
            </p>
          </section>
        </div>

        <aside>
          <Card className="p-5 shadow-lg shadow-navy-900/5 lg:sticky lg:top-24">
            {selected ? (
              <BookingPanel
                key={selected.id}
                room={selected}
                homestay={h}
                initialCheckIn={stay.checkIn}
                initialCheckOut={stay.checkOut}
                onDatesChange={(checkIn, checkOut) => setStay({ checkIn, checkOut })}
              />
            ) : (
              <p className="text-sm text-muted">Homestay này chưa có phòng đang mở.</p>
            )}
          </Card>
        </aside>
      </div>
    </div>
  )
}
