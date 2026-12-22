import { Pencil, Star } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { cx } from '../../lib/cx'
import { STATUS_LABELS, STATUS_TONES, formatDayMonth, formatVnd, nightsBetween } from '../../lib/format'
import SafeImage from '../SafeImage'
import { Badge, Button } from '../ui'
import BookingContact from './BookingContact'
import ReviewForm from './ReviewForm'
import { cancelNote, tabOf, type MyBooking } from './myBooking'

/** A finished or cancelled booking on a slim row: review it, or book the same room again. */
export default function PastRow({ booking: b, onReviewed }: { booking: MyBooking; onReviewed: () => void }) {
  const [reviewing, setReviewing] = useState(false)
  const place = b.room?.homestay
  const cancelled = tabOf(b) === 'cancelled'
  const cancelText = cancelNote(b)
  // The tab already says "Đã ở" / "Đã hủy"; only an unusual status needs its own badge.
  const plain = b.status === 'completed' || b.status === 'cancelled'

  function finishReview() {
    setReviewing(false)
    onReviewed()
  }

  return (
    <article className="overflow-hidden rounded-2xl border border-line bg-white">
      <div className="flex">
        <SafeImage src={b.room?.coverImage} alt={b.room?.name ?? b.code} className={cx('w-20 shrink-0 sm:w-32', cancelled && 'opacity-60 grayscale')} />
        <div className="flex min-w-0 flex-1 flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between sm:px-4">
          <div className="min-w-0 space-y-0.5">
            {!plain && <Badge tone={STATUS_TONES[b.status]}>{STATUS_LABELS[b.status]}</Badge>}
            {place && (
              <Link to={`/homestays/${place.id}`} className={cx('block font-semibold hover:text-ocean-500 hover:underline', cancelled ? 'text-muted' : 'text-navy-900')}>
                {place.name}
              </Link>
            )}
            <p className="text-sm text-muted">{[b.room?.name, place?.province].filter(Boolean).join(' · ')}</p>
            <p className={cx('text-sm', cancelled ? 'text-muted' : 'text-ink')}>
              <b className="font-semibold">
                {formatDayMonth(b.checkIn)} → {formatDayMonth(b.checkOut)}
              </b>
              {` · ${nightsBetween(b.checkIn, b.checkOut)} đêm · ${b.numGuests} khách`}
            </p>
            {cancelText && <p className="break-words text-sm text-muted">{cancelText}</p>}
            <BookingContact booking={b} />
            <p className="font-mono text-xs text-muted">{b.code}</p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-2 sm:flex-col sm:items-end">
            <span className={cx('font-bold', cancelled ? 'text-faint' : 'text-navy-900')}>{formatVnd(b.totalPrice)}</span>
            <div className="flex items-center gap-3">
              {b.review && (
                <span className="flex items-center gap-1 text-sm font-semibold text-navy-900">
                  <Star aria-hidden className="size-4 fill-ocean-500 text-ocean-500" strokeWidth={1.8} />
                  <span className="sr-only">Bạn đã đánh giá</span>
                  {b.review.rating}
                </span>
              )}
              {b.review?.canEdit && !reviewing && (
                <button type="button" onClick={() => setReviewing(true)} className="inline-flex items-center gap-1 whitespace-nowrap py-1 text-sm font-semibold text-ocean-500 hover:underline">
                  <Pencil aria-hidden className="size-3.5" strokeWidth={1.8} />
                  Sửa đánh giá
                </button>
              )}
              {place && !b.homestayPaused && (
                <Link to={`/homestays/${place.id}#room-${b.roomId}`} className="whitespace-nowrap py-1 text-sm font-semibold text-ocean-500 hover:underline">
                  Đặt lại
                </Link>
              )}
              {b.status === 'completed' && !b.review && !reviewing && (
                <Button className="whitespace-nowrap" onClick={() => setReviewing(true)}>
                  <Star aria-hidden className="size-4" strokeWidth={1.8} />
                  Đánh giá
                </Button>
              )}
            </div>
          </div>
        </div>
      </div>
      {reviewing && <ReviewForm bookingId={b.id} review={b.review} onClose={() => setReviewing(false)} onDone={finishReview} />}
    </article>
  )
}
