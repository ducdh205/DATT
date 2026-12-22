import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Star } from 'lucide-react'
import { Fragment, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import DucAvatar from '../chat/DucAvatar'
import PastRow from '../components/bookings/PastRow'
import TripCard from '../components/bookings/TripCard'
import { tabOf, type BookingTab, type MyBooking } from '../components/bookings/myBooking'
import { Alert, Button, PageTitle, QueryStatus } from '../components/ui'
import { apiFetch } from '../lib/api'
import { cx } from '../lib/cx'
import { queryKeys } from '../lib/queryKeys'
import { SEARCH_PATH } from '../lib/routes'

const TABS: { id: BookingTab; label: string }[] = [
  { id: 'upcoming', label: 'Sắp tới' },
  { id: 'done', label: 'Đã ở' },
  { id: 'cancelled', label: 'Đã hủy' },
]

/** How many past rows to show at first, and to add with each "Xem thêm". */
const PAGE_SIZE = 10

/** How long the result of an action stays on screen. */
const NOTICE_MS = 6000

/** '2026-11-25' → 'Tháng 11/2026'. */
const monthLabel = (iso: string) => `Tháng ${Number(iso.slice(5, 7))}/${iso.slice(0, 4)}`

function pillClass(active: boolean) {
  return cx(
    'flex shrink-0 items-center gap-1.5 rounded-full border px-4 py-2 text-sm font-semibold transition-colors',
    active ? 'border-navy-900 bg-navy-900 text-white' : 'border-line bg-white text-ink hover:border-navy-700',
  )
}

function NoTrips() {
  return (
    <div className="flex flex-col items-center gap-3 rounded-3xl border border-line bg-white px-6 py-12 text-center">
      <DucAvatar size={80} />
      <p className="text-balance font-display text-xl font-bold text-navy-900">Bạn chưa có chuyến nào sắp tới</p>
      <Link to={SEARCH_PATH} className="rounded-xl bg-navy-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-navy-700">
        Tìm homestay
      </Link>
    </div>
  )
}

export default function MyBookingsPage() {
  const qc = useQueryClient()
  const bookings = useQuery({ queryKey: queryKeys.myBookings, queryFn: () => apiFetch<MyBooking[]>('/bookings/mine?limit=50') })
  const [tab, setTab] = useState<BookingTab>('upcoming')
  const [onlyUnreviewed, setOnlyUnreviewed] = useState(false)
  const [limit, setLimit] = useState(PAGE_SIZE)
  const [notice, setNotice] = useState<string | null>(null)

  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(null), NOTICE_MS)
    return () => clearTimeout(timer)
  }, [notice])

  const all = bookings.data?.data ?? []
  const inTab = (id: BookingTab) => all.filter((b) => tabOf(b) === id)
  // The server sends the latest check-in first; upcoming trips read better soonest first.
  const upcoming = inTab('upcoming').sort((a, b) => a.checkIn.localeCompare(b.checkIn))
  const unreviewed = all.filter((b) => b.status === 'completed' && b.reviewRating == null)
  // Falls back to every stay once the last one is reviewed.
  const past = tab === 'done' && onlyUnreviewed && unreviewed.length > 0 ? unreviewed : inTab(tab)

  function openTab(id: BookingTab) {
    setTab(id)
    setOnlyUnreviewed(false)
    setLimit(PAGE_SIZE)
    setNotice(null)
  }
  function changed(message: string) {
    setNotice(message)
    qc.invalidateQueries({ queryKey: queryKeys.myBookings })
  }
  function cancelled(b: MyBooking, awaiting: boolean) {
    changed(awaiting ? 'Đã gửi yêu cầu hủy, chờ chủ nhà trả lời' : `Đã hủy đơn ${b.code}`)
  }

  return (
    <div>
      <PageTitle>Đơn của tôi</PageTitle>
      {/* Sticky, so the result of an action far down the list is still seen. */}
      {notice && (
        <div className="sticky top-20 z-20 mb-4">
          <Alert tone="success">{notice}</Alert>
        </div>
      )}
      <QueryStatus query={bookings} />

      {all.length > 0 && (
        <div role="tablist" aria-label="Lọc đơn" className="mb-4 flex gap-2 overflow-x-auto pb-1">
          {TABS.map((t) => (
            <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} onClick={() => openTab(t.id)} className={pillClass(tab === t.id)}>
              {t.label}
              <span className={cx('text-xs', tab === t.id ? 'text-mist-100' : 'text-muted')}>{inTab(t.id).length}</span>
            </button>
          ))}
        </div>
      )}

      {tab === 'upcoming' ? (
        <div className="space-y-4">
          {bookings.data && upcoming.length === 0 && <NoTrips />}
          {upcoming.map((b) => (
            <TripCard
              key={b.id}
              booking={b}
              onEdited={(needsConfirm) => changed(needsConfirm ? 'Đã đổi ngày, chờ chủ nhà xác nhận' : 'Đã cập nhật số khách')}
              onCancelled={(awaiting) => cancelled(b, awaiting)}
            />
          ))}
        </div>
      ) : (
        <div className="space-y-3">
          {tab === 'done' && unreviewed.length > 0 && (
            <button type="button" aria-pressed={onlyUnreviewed} onClick={() => setOnlyUnreviewed((v) => !v)} className={pillClass(onlyUnreviewed)}>
              <Star aria-hidden className="size-4" strokeWidth={1.8} />
              Chưa đánh giá
              <span className="text-xs">{unreviewed.length}</span>
            </button>
          )}
          {past.length === 0 && <p className="py-8 text-center text-sm text-muted">Không có đơn nào ở mục này.</p>}
          {past.slice(0, limit).map((b, i) => (
            <Fragment key={b.id}>
              {(i === 0 || monthLabel(b.checkIn) !== monthLabel(past[i - 1].checkIn)) && (
                <h2 className="pt-2 text-sm font-semibold text-muted">{monthLabel(b.checkIn)}</h2>
              )}
              <PastRow booking={b} onReviewed={() => changed('Cảm ơn bạn đã đánh giá')} />
            </Fragment>
          ))}
          {past.length > limit && (
            <Button variant="secondary" className="w-full" onClick={() => setLimit((n) => n + PAGE_SIZE)}>
              {`Xem thêm ${Math.min(PAGE_SIZE, past.length - limit)} đơn`}
            </Button>
          )}
        </div>
      )}
    </div>
  )
}
