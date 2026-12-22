import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CalendarDays, MapPin, Moon, Star, Users } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import DucAvatar from '../chat/DucAvatar'
import SafeImage from '../components/SafeImage'
import { Alert, Badge, Button, PageAlert, PageTitle, QueryStatus, Textarea } from '../components/ui'
import { ApiError, apiFetch, errorMessage } from '../lib/api'
import { cx } from '../lib/cx'
import { STATUS_LABELS, STATUS_TONES, formatDate, formatVnd, nightsBetween } from '../lib/format'
import type { Booking, BookingStatus } from '../lib/types'

/** GET /bookings/mine adds the guest's review rating (null until reviewed). */
type MyBooking = Booking & { reviewRating?: number | null }

const CANCELLABLE = new Set(['pending', 'confirmed'])

const TABS: { id: string; label: string; statuses?: BookingStatus[] }[] = [
  { id: 'all', label: 'Tất cả' },
  { id: 'upcoming', label: 'Sắp tới', statuses: ['pending', 'confirmed', 'checked_in'] },
  { id: 'done', label: 'Đã ở', statuses: ['completed'] },
  { id: 'cancelled', label: 'Đã hủy', statuses: ['cancelled', 'rejected'] },
]

/** "Hủy đơn" button; after one click it asks again before cancelling. */
function CancelControls({ asking, busy, onAsk, onBack, onConfirm }: { asking: boolean; busy: boolean; onAsk: () => void; onBack: () => void; onConfirm: () => void }) {
  if (!asking) {
    return (
      <Button variant="secondary" onClick={onAsk}>
        Hủy đơn
      </Button>
    )
  }
  return (
    <div className="flex gap-2">
      <Button variant="secondary" onClick={onBack}>
        Không
      </Button>
      <Button variant="danger" disabled={busy} onClick={onConfirm}>
        Xác nhận hủy
      </Button>
    </div>
  )
}

/** Stars plus a comment for a completed stay; a review sent earlier (409) counts as done too. */
function ReviewForm({ bookingId, onDone, onClose }: { bookingId: number; onDone: (rating: number | null) => void; onClose: () => void }) {
  const [rating, setRating] = useState(5)
  const [comment, setComment] = useState('')
  const send = useMutation({
    mutationFn: () => apiFetch('/reviews', { method: 'POST', json: { bookingId, rating, comment } }),
    onSuccess: () => onDone(rating),
    onError: (e) => {
      if (e instanceof ApiError && e.code === 'REVIEW_EXISTS') onDone(null)
    },
  })
  function submit(e: FormEvent) {
    e.preventDefault()
    send.mutate()
  }
  return (
    <form onSubmit={submit} aria-label="Đánh giá chuyến đi" className="space-y-3 border-t border-line p-4">
      <div className="flex items-center gap-1" role="radiogroup" aria-label="Số sao">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" role="radio" aria-checked={rating === n} aria-label={`${n} sao`} onClick={() => setRating(n)}>
            <Star aria-hidden className={cx('size-7', n <= rating ? 'fill-ocean-500 text-ocean-500' : 'text-silver-200')} strokeWidth={1.6} />
          </button>
        ))}
      </div>
      <Textarea
        rows={3}
        required
        maxLength={2000}
        aria-label="Nhận xét"
        placeholder="Phòng, chủ nhà, vị trí thế nào?"
        value={comment}
        onChange={(e) => setComment(e.target.value)}
      />
      {send.isError && !(send.error instanceof ApiError && send.error.code === 'REVIEW_EXISTS') && <Alert>{errorMessage(send.error)}</Alert>}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onClose}>
          Để sau
        </Button>
        <Button type="submit" disabled={send.isPending || !comment.trim()}>
          {send.isPending ? 'Đang gửi...' : 'Gửi đánh giá'}
        </Button>
      </div>
    </form>
  )
}

export default function MyBookingsPage() {
  const qc = useQueryClient()
  const bookings = useQuery({ queryKey: ['bookings', 'mine'], queryFn: () => apiFetch<MyBooking[]>('/bookings/mine?limit=50') })
  const [tab, setTab] = useState('all')
  const [confirming, setConfirming] = useState<number | null>(null)
  const [reviewing, setReviewing] = useState<number | null>(null)
  // Reviews sent from this page: the rating, or null when the server said the stay already had one.
  const [reviewed, setReviewed] = useState<Map<number, number | null>>(new Map())
  const [awaitingHost, setAwaitingHost] = useState<Set<number>>(new Set())
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const markAwaitingHost = (id: number) => setAwaitingHost((s) => new Set(s).add(id))

  const cancel = useMutation({
    mutationFn: (id: number) => apiFetch<{ status: string }>(`/bookings/${id}/cancel`, { method: 'POST', json: {} }),
    onSuccess: (res, id) => {
      setConfirming(null)
      if (res.data.status === 'pending_approval') markAwaitingHost(id)
      else setNotice(`Đã hủy đơn ${all.find((b) => b.id === id)?.code ?? ''}`)
      qc.invalidateQueries({ queryKey: ['bookings', 'mine'] })
    },
    onError: (e, id) => {
      setConfirming(null)
      if (e instanceof ApiError && e.code === 'APPROVAL_PENDING') markAwaitingHost(id)
      else setError(errorMessage(e))
    },
  })

  const all = bookings.data?.data ?? []
  const inTab = (b: MyBooking, id: string) => {
    const statuses = TABS.find((t) => t.id === id)?.statuses
    return !statuses || statuses.includes(b.status)
  }
  const shown = all.filter((b) => inTab(b, tab))

  return (
    <div>
      <PageTitle>Đơn của tôi</PageTitle>
      {error && <PageAlert>{error}</PageAlert>}
      {notice && <PageAlert tone="success">{notice}</PageAlert>}
      <QueryStatus query={bookings} />
      {bookings.data && all.length === 0 && (
        <div className="flex flex-col items-center gap-3 rounded-3xl border border-line bg-white px-6 py-12 text-center">
          <DucAvatar size={80} />
          <p className="font-display text-xl font-bold text-navy-900">Bạn chưa có chuyến đi nào</p>
          <p className="text-sm text-muted">Chọn một điểm đến, Đức sẽ giúp bạn tìm chỗ ở ưng ý.</p>
          <Link to="/" className="rounded-xl bg-navy-900 px-4 py-2 text-sm font-semibold text-white hover:bg-navy-700">
            Tìm homestay
          </Link>
        </div>
      )}
      {all.length > 0 && (
        <div role="tablist" aria-label="Lọc đơn" className="mb-4 flex gap-2 overflow-x-auto pb-1">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className={cx(
                'flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm font-medium',
                tab === t.id ? 'border-navy-900 bg-navy-900 text-white' : 'border-line bg-white text-ink hover:border-navy-700',
              )}
            >
              {t.label}
              <span className={cx('text-xs', tab === t.id ? 'text-mist-100' : 'text-faint')}>{all.filter((b) => inTab(b, t.id)).length}</span>
            </button>
          ))}
        </div>
      )}
      {all.length > 0 && shown.length === 0 && <p className="py-8 text-center text-sm text-muted">Không có đơn nào ở mục này.</p>}
      <div className="space-y-4">
        {shown.map((b) => {
          const rating = reviewed.has(b.id) ? reviewed.get(b.id) : b.reviewRating
          const isReviewed = reviewed.has(b.id) || rating != null
          return (
            <article key={b.id} className="overflow-hidden rounded-2xl border border-line bg-white shadow-[0_4px_20px_-8px_rgba(11,42,91,0.12)]">
              <div className="flex">
                <SafeImage src={b.room?.coverImage} alt={b.room?.name ?? b.code} className="w-24 shrink-0 sm:w-48" />
                <div className="flex min-w-0 flex-1 flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={STATUS_TONES[b.status]}>{STATUS_LABELS[b.status]}</Badge>
                      {awaitingHost.has(b.id) && <Badge tone="amber">Chờ chủ nhà duyệt hủy</Badge>}
                      <span className="font-mono text-xs text-faint">{b.code}</span>
                    </div>
                    {b.room?.homestay && (
                      <Link to={`/homestays/${b.room.homestay.id}`} className="block font-semibold text-navy-900 hover:text-ocean-500 hover:underline">
                        {b.room.homestay.name}
                      </Link>
                    )}
                    <p className="flex flex-wrap items-center gap-1 text-sm text-muted">
                      {b.room?.name}
                      {b.room?.homestay && (
                        <span className="flex items-center gap-0.5">
                          <MapPin aria-hidden className="ml-1 size-3.5 shrink-0" strokeWidth={1.8} />
                          {b.room.homestay.province}
                        </span>
                      )}
                    </p>
                    <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink">
                      <span className="flex items-center gap-1">
                        <CalendarDays aria-hidden className="size-4 text-muted" strokeWidth={1.8} />
                        {formatDate(b.checkIn)} → {formatDate(b.checkOut)}
                      </span>
                      <span className="flex items-center gap-1">
                        <Moon aria-hidden className="size-4 text-muted" strokeWidth={1.8} />
                        {nightsBetween(b.checkIn, b.checkOut)} đêm
                      </span>
                      <span className="flex items-center gap-1">
                        <Users aria-hidden className="size-4 text-muted" strokeWidth={1.8} />
                        {b.numGuests} khách
                      </span>
                    </p>
                    {b.statusReason && <p className="text-sm text-faint">Lý do: {b.statusReason}</p>}
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 sm:flex-col sm:items-end">
                    <span className="text-lg font-bold text-navy-900">{formatVnd(b.totalPrice)}</span>
                    {CANCELLABLE.has(b.status) && !awaitingHost.has(b.id) && (
                      <CancelControls
                        asking={confirming === b.id}
                        busy={cancel.isPending}
                        onAsk={() => setConfirming(b.id)}
                        onBack={() => setConfirming(null)}
                        onConfirm={() => cancel.mutate(b.id)}
                      />
                    )}
                    {b.status === 'completed' &&
                      (isReviewed ? (
                        <span className="flex items-center gap-1 text-sm font-medium text-navy-700">
                          <Star aria-hidden className="size-4 fill-ocean-500 text-ocean-500" strokeWidth={1.8} />
                          {rating != null ? `${rating} · ` : ''}Đã đánh giá
                        </span>
                      ) : (
                        reviewing !== b.id && (
                          <Button variant="secondary" onClick={() => setReviewing(b.id)}>
                            Viết đánh giá
                          </Button>
                        )
                      ))}
                  </div>
                </div>
              </div>
              {reviewing === b.id && !isReviewed && (
                <ReviewForm
                  bookingId={b.id}
                  onClose={() => setReviewing(null)}
                  onDone={(r) => {
                    setReviewing(null)
                    setReviewed((m) => new Map(m).set(b.id, r))
                  }}
                />
              )}
            </article>
          )
        })}
      </div>
    </div>
  )
}
