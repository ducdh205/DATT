import { useQuery } from '@tanstack/react-query'
import { useEffect, useState, type ReactNode } from 'react'
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useDuc } from '../chat/DucContext'
import BookingPanel from '../components/BookingPanel'
import AmenityGrid from '../components/detail/AmenityGrid'
import ClampText from '../components/detail/ClampText'
import DetailHeader from '../components/detail/DetailHeader'
import MobileBookingBar from '../components/detail/MobileBookingBar'
import { LoadProblem, LoadingPage } from '../components/detail/PageStates'
import Policies from '../components/detail/Policies'
import ReviewsSection from '../components/detail/ReviewsSection'
import RoomOption from '../components/detail/RoomOption'
import SectionNav, { type NavSection } from '../components/detail/SectionNav'
import SimilarHomestays from '../components/detail/SimilarHomestays'
import { readStay, stayQuery, type Stay } from '../components/detail/stayUrl'
import Gallery from '../components/Gallery'
import { Card } from '../components/ui'
import { apiFetch } from '../lib/api'
import { roomAmenityCodes } from '../lib/format'
import { galleryImages } from '../lib/gallery'
import { queryKeys } from '../lib/queryKeys'
import type { AmenityCode, Homestay, Room } from '../lib/types'

const SECTIONS: NavSection[] = [
  { id: 'rooms', label: 'Phòng' },
  { id: 'reviews', label: 'Đánh giá' },
  { id: 'amenities', label: 'Tiện ích' },
  { id: 'intro', label: 'Giới thiệu' },
  { id: 'rules', label: 'Chính sách' },
]

/** Một phần của trang. scroll-mt chừa chỗ để thanh menu dính ở trên không che mất tiêu đề. */
function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-[calc(var(--detail-sticky,8rem)+0.75rem)] space-y-4">
      <h2 className="font-display text-2xl text-navy-900">{title}</h2>
      {children}
    </section>
  )
}

/** Mỗi tiện ích có ở bao nhiêu phòng, tiện ích phổ biến nhất đứng đầu. */
function countAmenities(rooms: Room[]): { code: AmenityCode; rooms: number }[] {
  const counts = new Map<AmenityCode, number>()
  for (const room of rooms) {
    for (const code of roomAmenityCodes(room)) counts.set(code, (counts.get(code) ?? 0) + 1)
  }
  return [...counts].map(([code, count]) => ({ code, rooms: count })).sort((a, b) => b.rooms - a.rooms)
}

/** Phòng đang chọn: theo địa chỉ trang (#room-12), không có thì phòng đầu tiên đủ chỗ cho số khách. */
function findSelectedRoom(rooms: Room[], hash: string, guests = 1): Room | undefined {
  const roomId = Number(hash.match(/^#room-(\d+)$/)?.[1])
  return rooms.find((room) => room.id === roomId) ?? rooms.find((room) => room.capacity >= guests) ?? rooms[0]
}

const isDesktop = () => window.matchMedia?.('(min-width: 1024px)').matches

function scrollToBooking(behavior?: ScrollBehavior) {
  document.getElementById('booking')?.scrollIntoView?.({ behavior, block: 'start' })
}

export default function HomestayDetailPage() {
  const { id } = useParams()
  const homestay = useQuery({
    queryKey: queryKeys.homestay(id),
    queryFn: () => apiFetch<Homestay>(`/homestays/${id}`),
  })

  // Mở homestay thì xem từ đầu trang (ảnh, tên), kể cả khi link có sẵn phòng. Riêng khách vừa đăng nhập xong đang
  // đặt dở thì đưa thẳng tới khung đặt phòng.
  const [fromLogin] = useState(useLocation().state?.fromLogin === true)
  useEffect(() => {
    if (!fromLogin) window.scrollTo(0, 0)
  }, [id, fromLogin])
  useEffect(() => {
    if (homestay.isSuccess && fromLogin) scrollToBooking()
  }, [homestay.isSuccess, fromLogin])

  if (homestay.isLoading) return <LoadingPage />
  if (homestay.isError) return <LoadProblem error={homestay.error} onRetry={() => homestay.refetch()} />
  return <HomestayDetail homestay={homestay.data!.data} />
}

function HomestayDetail({ homestay }: { homestay: Homestay }) {
  const [params] = useSearchParams()
  const { hash } = useLocation()
  const navigate = useNavigate()
  const { ask } = useDuc()

  // Kỳ ở và phòng đang chọn nằm trên địa chỉ trang, nên tải lại, bấm Back hay gửi link đều giữ nguyên.
  const stay = readStay(params)
  const rooms = (homestay.rooms ?? []).filter((room) => room.status === 'active')
  const selected = findSelectedRoom(rooms, hash, stay.guests)
  const amenities = countAmenities(rooms)
  const sections = SECTIONS.filter((section) => section.id !== 'amenities' || amenities.length > 0)

  function updateUrl(nextStay: Stay, roomId: number) {
    navigate({ search: stayQuery(nextStay), hash: `room-${roomId}` }, { replace: true })
  }
  function pickRoom(roomId: number) {
    updateUrl(stay, roomId)
    // Trên điện thoại khung đặt phòng nằm dưới danh sách phòng, phải cuộn tới để khách thấy giá mới.
    if (!isDesktop()) scrollToBooking('smooth')
  }

  return (
    <div className="space-y-6">
      <Gallery images={galleryImages(rooms)} name={homestay.name} />

      <DetailHeader homestay={homestay} />

      <SectionNav sections={sections} onAsk={() => ask(`Cho mình hỏi về homestay ${homestay.name}`)} />

      {/* Điện thoại: khung đặt phòng nằm ngay dưới danh sách phòng. Máy tính: nó là cột bên phải, dính theo khi cuộn. */}
      <div className="grid grid-cols-1 gap-x-8 gap-y-12 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <Section id="rooms" title={`Danh sách phòng (${rooms.length})`}>
            <div className="space-y-3">
              {rooms.map((room) => (
                <RoomOption key={room.id} room={room} stay={stay} selected={selected?.id === room.id} onPick={() => pickRoom(room.id)} />
              ))}
            </div>
          </Section>
        </div>

        <aside className="lg:col-start-3 lg:row-span-2 lg:row-start-1">
          <div id="booking" className="scroll-mt-[calc(var(--detail-sticky,8rem)+0.75rem)] lg:sticky lg:top-[calc(var(--detail-sticky,7rem)+1rem)]">
            <Card className="p-5 shadow-lg shadow-navy-900/5">
              {selected ? (
                <BookingPanel key={selected.id} room={selected} homestay={homestay} stay={stay} onStayChange={(next) => updateUrl(next, selected.id)} />
              ) : (
                <p className="text-sm text-muted">Homestay này chưa có phòng đang mở.</p>
              )}
            </Card>
          </div>
        </aside>

        <div className="space-y-12 lg:col-span-2">
          <Section id="reviews" title="Đánh giá">
            <ReviewsSection homestayId={homestay.id} rating={homestay.rating ?? null} reviewCount={homestay.reviewCount ?? 0} />
          </Section>

          {amenities.length > 0 && (
            <Section id="amenities" title="Tiện ích">
              <AmenityGrid amenities={amenities} roomCount={rooms.length} />
            </Section>
          )}

          <Section id="intro" title="Giới thiệu">
            <ClampText text={homestay.description} max={240} clamp="line-clamp-3" />
          </Section>

          <Section id="rules" title="Chính sách & nội quy">
            <Policies homestay={homestay} checkIn={stay.checkIn} />
          </Section>
        </div>
      </div>

      <div className="pt-6">
        <SimilarHomestays homestayId={homestay.id} />
      </div>

      {selected && <MobileBookingBar room={selected} stay={stay} onBook={() => scrollToBooking('smooth')} />}
    </div>
  )
}
