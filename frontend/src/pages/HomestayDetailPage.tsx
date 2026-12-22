import { useQuery } from '@tanstack/react-query'
import { BedDouble, Check, ChevronDown, ExternalLink, Images, LogIn, LogOut, Maximize, MapPin, ScrollText, ShieldCheck, Star, Users } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { useLocation, useParams, useSearchParams } from 'react-router-dom'
import { useDuc } from '../chat/DucContext'
import BookingPanel from '../components/BookingPanel'
import AmenityGrid from '../components/detail/AmenityGrid'
import ReviewsSection from '../components/detail/ReviewsSection'
import SectionNav, { type NavSection } from '../components/detail/SectionNav'
import SimilarHomestays from '../components/detail/SimilarHomestays'
import Gallery from '../components/Gallery'
import Lightbox from '../components/Lightbox'
import SafeImage from '../components/SafeImage'
import { Alert, Badge, Button, Card } from '../components/ui'
import { apiFetch, errorMessage } from '../lib/api'
import { cx } from '../lib/cx'
import { AMENITY_LABELS, POLICY_LABELS, formatRating, formatVnd, reviewedRating, roomAmenityCodes, roomTypeLabel } from '../lib/format'
import { galleryImages } from '../lib/gallery'
import type { AmenityCode, Homestay, Room } from '../lib/types'

const INTRO_CLAMP = 240

const SECTIONS: NavSection[] = [
  { id: 'rooms', label: 'Phòng' },
  { id: 'reviews', label: 'Đánh giá' },
  { id: 'amenities', label: 'Tiện ích' },
  { id: 'intro', label: 'Giới thiệu' },
  { id: 'checkin', label: 'Nhận–trả phòng' },
  { id: 'rules', label: 'Chính sách' },
]

/** A page section the nav jumps to; scroll-mt keeps its title clear of the sticky header and nav. */
function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-[calc(var(--detail-sticky,8rem)+0.75rem)] space-y-4">
      <h2 className="font-display text-2xl text-navy-900">{title}</h2>
      {children}
    </section>
  )
}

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
    <div>
      <p className={cx('whitespace-pre-line leading-relaxed text-ink', long && !open && 'line-clamp-3')}>{text}</p>
      {long && (
        <button type="button" onClick={() => setOpen((v) => !v)} className="mt-1 text-sm font-semibold text-ocean-500 hover:underline">
          {open ? 'Thu gọn' : 'Xem thêm'}
        </button>
      )}
    </div>
  )
}

/** The room's photo; with photos it is a button that opens them in the lightbox, with a count when there are several. */
function RoomPhoto({ room }: { room: Room }) {
  const [open, setOpen] = useState<number | null>(null)
  const urls = [...(room.images ?? [])].sort((a, b) => a.sortOrder - b.sortOrder).map((i) => i.url)
  if (urls.length === 0) return <SafeImage alt={room.name} className="w-28 shrink-0 sm:w-40" />
  return (
    <>
      <button type="button" aria-label={`Xem ảnh phòng ${room.name}`} onClick={() => setOpen(0)} className="group relative w-28 shrink-0 overflow-hidden sm:w-40">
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

/** A room to choose: photo, name, guests, price; type, size, amenities and description behind "Chi tiết". */
function RoomOption({ room, selected, onPick }: { room: Room; selected: boolean; onPick: () => void }) {
  const [details, setDetails] = useState(false)
  return (
    <div
      id={`room-${room.id}`}
      data-testid={`room-${room.id}`}
      className={cx('overflow-hidden rounded-2xl border bg-white', selected ? 'border-ocean-500 ring-2 ring-ocean-500/20' : 'border-line')}
    >
      <div className="flex gap-4">
        <RoomPhoto room={room} />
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
                className="flex items-center gap-0.5 whitespace-nowrap text-sm font-medium text-muted hover:text-navy-900"
              >
                Chi tiết
                <ChevronDown aria-hidden className={cx('size-4 transition-transform', details && 'rotate-180')} strokeWidth={1.8} />
              </button>
              {selected ? (
                <span className="flex items-center gap-1 whitespace-nowrap text-sm font-semibold text-ocean-500">
                  <Check aria-hidden className="size-4" strokeWidth={1.8} /> Đang chọn
                </span>
              ) : (
                <Button variant="secondary" className="whitespace-nowrap" onClick={onPick}>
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
              {roomTypeLabel(room.roomType)}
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
  const { ask } = useDuc()
  // A new homestay (e.g. from "Mọi người cũng xem" at the bottom) opens at the top, unless the link targets a room.
  useEffect(() => {
    if (!window.location.hash.startsWith('#room-')) window.scrollTo(0, 0)
  }, [id])
  // Dates live here (seeded from the URL) so switching rooms, which remounts the booking panel, keeps them.
  const [stay, setStay] = useState({
    checkIn: params.get('checkIn') ?? undefined,
    checkOut: params.get('checkOut') ?? undefined,
    guests: Number(params.get('guests')) || undefined,
  })
  const homestay = useQuery({
    queryKey: ['homestay', id],
    queryFn: () => apiFetch<Homestay>(`/homestays/${id}`),
  })
  // Back from login (or a link to a room): bring the booking box into view once the page has loaded.
  const loaded = homestay.isSuccess
  useEffect(() => {
    if (loaded && window.location.hash.startsWith('#room-')) document.getElementById('booking')?.scrollIntoView({ block: 'start' })
  }, [loaded])

  if (homestay.isLoading) return <p className="text-muted">Đang tải...</p>
  if (homestay.isError) return <Alert>{errorMessage(homestay.error)}</Alert>
  const h = homestay.data!.data
  const rooms = (h.rooms ?? []).filter((r) => r.status === 'active')
  const fromLink = Number(hash.match(/^#room-(\d+)$/)?.[1])
  const selected = rooms.find((r) => r.id === (picked ?? fromLink)) ?? rooms[0]
  const amenities = [...new Set(rooms.flatMap((r) => roomAmenityCodes(r)))] as AmenityCode[]
  const rating = reviewedRating(h)
  const address = [h.address, h.district, h.province].filter(Boolean).join(', ')
  // On phones the booking box sits under the rooms: bring it up so the visitor sees the new price.
  const pickRoom = (roomId: number) => {
    setPicked(roomId)
    if (!window.matchMedia?.('(min-width: 1024px)').matches) document.getElementById('booking')?.scrollIntoView?.({ behavior: 'smooth', block: 'start' })
  }
  const askAbout = () => ask(`Cho mình hỏi về homestay ${h.name}`)
  const sections = SECTIONS.filter((s) => s.id !== 'amenities' || amenities.length > 0)

  return (
    <div className="space-y-6">
      <Gallery images={galleryImages(rooms)} name={h.name} />

      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
        <div className="min-w-0 space-y-2">
          <h1 className="font-display text-3xl text-navy-900 sm:text-4xl">{h.name}</h1>
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-ink">
            <span className="flex items-center gap-1.5">
              <MapPin aria-hidden className="size-4 shrink-0 text-navy-700" strokeWidth={1.8} />
              {address}
            </span>
            <a
              href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`}
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-1 text-sm font-semibold text-ocean-500 hover:underline"
            >
              Xem bản đồ
              <ExternalLink aria-hidden className="size-3.5" strokeWidth={1.8} />
            </a>
          </p>
        </div>
        <p className="flex items-center gap-1.5 text-ink">
          <Star aria-hidden className="size-5 fill-ocean-500 text-ocean-500" strokeWidth={1.8} />
          {rating != null ? (
            <>
              <b className="text-lg">{formatRating(rating)}</b>
              <span className="text-muted">({h.reviewCount} đánh giá)</span>
            </>
          ) : (
            <b>Mới</b>
          )}
        </p>
      </div>

      <SectionNav sections={sections} onAsk={askAbout} />

      {/* On phones the booking box comes right after the rooms; on desktop it is a sticky side column. */}
      <div className="grid gap-x-8 gap-y-12 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <Section id="rooms" title={`Danh sách phòng (${rooms.length})`}>
            <div className="space-y-3">
              {rooms.map((r) => (
                <RoomOption key={r.id} room={r} selected={selected?.id === r.id} onPick={() => pickRoom(r.id)} />
              ))}
            </div>
          </Section>
        </div>

        <aside className="lg:col-start-3 lg:row-span-2 lg:row-start-1">
          <div id="booking" className="scroll-mt-[calc(var(--detail-sticky,8rem)+0.75rem)] lg:sticky lg:top-[calc(var(--detail-sticky,7rem)+1rem)]">
            <Card className="p-5 shadow-lg shadow-navy-900/5">
              {selected ? (
                <BookingPanel
                  key={selected.id}
                  room={selected}
                  homestay={h}
                  initialCheckIn={stay.checkIn}
                  initialCheckOut={stay.checkOut}
                  initialGuests={stay.guests}
                  onDatesChange={(checkIn, checkOut, guests) => setStay({ checkIn, checkOut, guests })}
                />
              ) : (
                <p className="text-sm text-muted">Homestay này chưa có phòng đang mở.</p>
              )}
            </Card>
          </div>
        </aside>

        <div className="space-y-12 lg:col-span-2">
          <Section id="reviews" title="Đánh giá">
            <ReviewsSection homestayId={h.id} rating={h.rating ?? null} reviewCount={h.reviewCount ?? 0} />
          </Section>

          {amenities.length > 0 && (
            <Section id="amenities" title="Tiện ích">
              <AmenityGrid codes={amenities} />
            </Section>
          )}

          <Section id="intro" title="Giới thiệu">
            <Intro text={h.description} />
          </Section>

          <Section id="checkin" title="Nhận–trả phòng">
            <div className="grid gap-5 sm:grid-cols-3">
              <InfoBlock icon={LogIn} title="Nhận phòng">
                Nhận phòng từ {h.checkInTime ?? '14:00'}
              </InfoBlock>
              <InfoBlock icon={LogOut} title="Trả phòng">
                Trả phòng trước {h.checkOutTime ?? '12:00'}
              </InfoBlock>
              <InfoBlock icon={ShieldCheck} title="Chính sách hủy">
                {POLICY_LABELS[h.cancellationPolicy] ?? h.cancellationPolicy}
              </InfoBlock>
            </div>
          </Section>

          <Section id="rules" title="Chính sách homestay">
            <InfoBlock icon={ScrollText} title="Nội quy">
              <p className="whitespace-pre-line">{h.houseRules}</p>
            </InfoBlock>
          </Section>
        </div>
      </div>

      <div className="pt-6">
        <SimilarHomestays homestayId={h.id} />
      </div>
    </div>
  )
}
