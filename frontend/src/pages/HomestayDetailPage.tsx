import { useQuery } from '@tanstack/react-query'
import { Ban, Check, ExternalLink, LogIn, LogOut, MapPin, SearchX, ShieldCheck, Star } from 'lucide-react'
import { useEffect, type ReactNode } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useDuc } from '../chat/DucContext'
import BookingPanel from '../components/BookingPanel'
import AmenityGrid from '../components/detail/AmenityGrid'
import ClampText from '../components/detail/ClampText'
import { parseHouseRules } from '../components/detail/houseRules'
import MobileBookingBar from '../components/detail/MobileBookingBar'
import ReviewsSection from '../components/detail/ReviewsSection'
import RoomOption from '../components/detail/RoomOption'
import SectionNav, { type NavSection } from '../components/detail/SectionNav'
import SimilarHomestays from '../components/detail/SimilarHomestays'
import { readStay, stayQuery, type Stay } from '../components/detail/stay'
import Gallery from '../components/Gallery'
import { Button, Card } from '../components/ui'
import { ApiError, apiFetch, errorMessage } from '../lib/api'
import { cx } from '../lib/cx'
import { POLICY_LABELS, formatRating, reviewedRating, roomAmenityCodes } from '../lib/format'
import { galleryImages } from '../lib/gallery'
import { SEARCH_PATH } from '../lib/routes'
import type { AmenityCode, Homestay, Room } from '../lib/types'

const SECTIONS: NavSection[] = [
  { id: 'rooms', label: 'Phòng' },
  { id: 'reviews', label: 'Đánh giá' },
  { id: 'amenities', label: 'Tiện ích' },
  { id: 'intro', label: 'Giới thiệu' },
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

function InfoBlock({ icon: Icon, title, children }: { icon: typeof LogIn; title: string; children: ReactNode }) {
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

/** The host's rules as a short list: what is not allowed stands out from the rest. */
function HouseRules({ rules }: { rules: string[] }) {
  return (
    <ul aria-label="Nội quy" className="grid gap-x-6 gap-y-3 rounded-2xl border border-line bg-white p-5 text-sm text-ink sm:grid-cols-2">
      {rules.map((rule) => {
        const banned = /^(không|cấm) /i.test(rule)
        const Icon = banned ? Ban : Check
        return (
          <li key={rule} className="flex gap-2">
            <Icon aria-hidden className={cx('mt-0.5 size-4 shrink-0', banned ? 'text-rose-600' : 'text-navy-700')} strokeWidth={1.8} />
            {rule}
          </li>
        )
      })}
    </ul>
  )
}

/** Grey shapes where the photos, title, rooms and booking box will be. */
function LoadingPage() {
  const block = 'rounded-3xl bg-mist-100'
  return (
    <div role="status" aria-label="Đang tải" className="animate-pulse space-y-6">
      <div className={cx(block, 'h-64 sm:h-96')} />
      <div className={cx(block, 'h-10 w-2/3 sm:w-1/3')} />
      <div className="grid gap-8 lg:grid-cols-3">
        <div className="space-y-3 lg:col-span-2">
          <div className={cx(block, 'h-36')} />
          <div className={cx(block, 'h-36')} />
        </div>
        <div className={cx(block, 'h-80')} />
      </div>
    </div>
  )
}

/** No such homestay (wrong link, hidden or deleted), or the server did not answer. */
function LoadProblem({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const missing = error instanceof ApiError && (error.status === 404 || error.status === 400)
  return (
    <div className="mx-auto max-w-md space-y-4 py-16 text-center">
      <span className="mx-auto flex size-16 items-center justify-center rounded-2xl bg-mist-100 text-navy-900">
        <SearchX aria-hidden className="size-8" strokeWidth={1.6} />
      </span>
      <h1 className="font-display text-2xl font-bold text-navy-900">{missing ? 'Không tìm thấy homestay này' : errorMessage(error)}</h1>
      {missing ? (
        <>
          <p className="text-muted">Có thể đường dẫn bị sai hoặc homestay đã ngừng nhận khách.</p>
          <Link to={SEARCH_PATH} className="inline-block rounded-xl bg-navy-900 px-5 py-3 text-sm font-semibold text-white hover:bg-navy-700">
            Tìm homestay khác
          </Link>
        </>
      ) : (
        <Button onClick={onRetry}>Thử lại</Button>
      )}
    </div>
  )
}

/** Each amenity with how many of the rooms have it, the most common first. */
function countAmenities(rooms: Room[]): { code: AmenityCode; rooms: number }[] {
  const counts = new Map<AmenityCode, number>()
  for (const code of rooms.flatMap((r) => roomAmenityCodes(r))) counts.set(code, (counts.get(code) ?? 0) + 1)
  return [...counts].map(([code, n]) => ({ code, rooms: n })).sort((a, b) => b.rooms - a.rooms)
}

export default function HomestayDetailPage() {
  const { id } = useParams()
  const [params] = useSearchParams()
  const { hash } = useLocation()
  const navigate = useNavigate()
  const { ask } = useDuc()
  // A new homestay (e.g. from "Mọi người cũng xem" at the bottom) opens at the top, unless the link targets a room.
  useEffect(() => {
    if (!window.location.hash.startsWith('#room-')) window.scrollTo(0, 0)
  }, [id])
  // The address holds the stay and the chosen room, so a refresh, "back" or a shared link keeps them.
  const stay = readStay(params)
  const update = (next: Stay, roomId: number) => navigate({ search: stayQuery(next), hash: `room-${roomId}` }, { replace: true })
  const homestay = useQuery({
    queryKey: ['homestay', id],
    queryFn: () => apiFetch<Homestay>(`/homestays/${id}`),
  })
  // Back from login (or a link to a room): bring the booking box into view once the page has loaded.
  const loaded = homestay.isSuccess
  useEffect(() => {
    if (loaded && window.location.hash.startsWith('#room-')) document.getElementById('booking')?.scrollIntoView({ block: 'start' })
  }, [loaded])

  if (homestay.isLoading) return <LoadingPage />
  if (homestay.isError) return <LoadProblem error={homestay.error} onRetry={() => homestay.refetch()} />
  const h = homestay.data!.data
  const rooms = (h.rooms ?? []).filter((r) => r.status === 'active')
  const picked = Number(hash.match(/^#room-(\d+)$/)?.[1])
  // Nothing chosen yet: the first room that holds everyone.
  const selected = rooms.find((r) => r.id === picked) ?? rooms.find((r) => r.capacity >= (stay.guests ?? 1)) ?? rooms[0]
  const amenities = countAmenities(rooms)
  const { rules, cancelNote } = parseHouseRules(h.houseRules)
  const rating = reviewedRating(h)
  const address = [h.address, h.district, h.province].filter(Boolean).join(', ')
  // On phones the booking box sits under the rooms: bring it up so the visitor sees the new price.
  const showBooking = () => document.getElementById('booking')?.scrollIntoView?.({ behavior: 'smooth', block: 'start' })
  const pickRoom = (roomId: number) => {
    update(stay, roomId)
    if (!window.matchMedia?.('(min-width: 1024px)').matches) showBooking()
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
      <div className="grid grid-cols-1 gap-x-8 gap-y-12 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <Section id="rooms" title={`Danh sách phòng (${rooms.length})`}>
            <div className="space-y-3">
              {rooms.map((r) => (
                <RoomOption key={r.id} room={r} stay={stay} selected={selected?.id === r.id} onPick={() => pickRoom(r.id)} />
              ))}
            </div>
          </Section>
        </div>

        <aside className="lg:col-start-3 lg:row-span-2 lg:row-start-1">
          <div id="booking" className="scroll-mt-[calc(var(--detail-sticky,8rem)+0.75rem)] lg:sticky lg:top-[calc(var(--detail-sticky,7rem)+1rem)]">
            <Card className="p-5 shadow-lg shadow-navy-900/5">
              {selected ? (
                <BookingPanel key={selected.id} room={selected} homestay={h} stay={stay} onStayChange={(next) => update(next, selected.id)} />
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
              <AmenityGrid amenities={amenities} roomCount={rooms.length} />
            </Section>
          )}

          <Section id="intro" title="Giới thiệu">
            <ClampText text={h.description} max={240} clamp="line-clamp-3" />
          </Section>

          <Section id="rules" title="Chính sách & nội quy">
            <div className="grid gap-5 sm:grid-cols-[1fr_1fr_2fr]">
              <InfoBlock icon={LogIn} title="Nhận phòng">
                Từ {h.checkInTime ?? '14:00'}
              </InfoBlock>
              <InfoBlock icon={LogOut} title="Trả phòng">
                Trước {h.checkOutTime ?? '12:00'}
              </InfoBlock>
              <InfoBlock icon={ShieldCheck} title="Hủy phòng">
                {POLICY_LABELS[h.cancellationPolicy] ?? h.cancellationPolicy}. {cancelNote || 'Hủy muộn hơn cần chủ nhà duyệt.'}
              </InfoBlock>
            </div>
            {rules.length > 0 && <HouseRules rules={rules} />}
          </Section>
        </div>
      </div>

      <div className="pt-6">
        <SimilarHomestays homestayId={h.id} />
      </div>

      {selected && <MobileBookingBar room={selected} onBook={showBooking} />}
    </div>
  )
}
