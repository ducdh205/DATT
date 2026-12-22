import { useMutation } from '@tanstack/react-query'
import { Star } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { ApiError, apiFetch, errorMessage } from '../../lib/api'
import { cx } from '../../lib/cx'
import { Alert, Button, Textarea } from '../ui'
import type { OwnReview } from './myBooking'

const RATING_WORDS = ['Tệ', 'Chưa tốt', 'Tạm được', 'Tốt', 'Tuyệt vời']

type Props = { bookingId: number; review?: OwnReview | null; onDone: () => void; onClose: () => void }

/** Số sao và nhận xét cho một chuyến đã ở xong. Có `review` thì là sửa đánh giá cũ. */
export default function ReviewForm({ bookingId, review, onDone, onClose }: Props) {
  // 0 là chưa chọn: không chấm sẵn 5 sao thay khách.
  const [rating, setRating] = useState(review?.rating ?? 0)
  const [comment, setComment] = useState(review?.comment ?? '')
  const send = useMutation({
    mutationFn: () => {
      if (review) return apiFetch(`/reviews/${review.id}`, { method: 'PATCH', json: { rating, comment } })
      return apiFetch('/reviews', { method: 'POST', json: { bookingId, rating, comment } })
    },
    onSuccess: onDone,
    onError: (e) => {
      // Đã gửi trước đó (bấm hai lần, hoặc ở tab khác) thì cũng là xong.
      if (e instanceof ApiError && e.code === 'REVIEW_EXISTS') onDone()
    },
  })
  function submit(e: FormEvent) {
    e.preventDefault()
    send.mutate()
  }
  const submitLabel = review ? 'Lưu đánh giá' : 'Gửi đánh giá'
  return (
    <form onSubmit={submit} aria-label="Đánh giá chuyến đi" className="space-y-3 border-t border-line p-4">
      <div className="flex items-center gap-3">
        <div className="flex" role="radiogroup" aria-label="Số sao">
          {RATING_WORDS.map((word, i) => (
            <button key={word} type="button" role="radio" aria-checked={rating === i + 1} aria-label={`${i + 1} sao`} onClick={() => setRating(i + 1)} className="p-1">
              <Star aria-hidden className={cx('size-8', i < rating ? 'fill-ocean-500 text-ocean-500' : 'text-silver-200')} strokeWidth={1.6} />
            </button>
          ))}
        </div>
        <span className="text-sm font-semibold text-navy-900">{RATING_WORDS[rating - 1] ?? 'Chọn số sao'}</span>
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
      {send.isError && <Alert>{errorMessage(send.error)}</Alert>}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onClose}>
          Để sau
        </Button>
        <Button type="submit" disabled={send.isPending || rating === 0 || !comment.trim()}>
          {send.isPending ? 'Đang gửi...' : submitLabel}
        </Button>
      </div>
    </form>
  )
}
