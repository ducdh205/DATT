import { useMutation } from '@tanstack/react-query'
import { Star } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { ApiError, apiFetch, errorMessage } from '../../lib/api'
import { cx } from '../../lib/cx'
import { Alert, Button, Textarea } from '../ui'

const RATING_WORDS = ['Tệ', 'Chưa tốt', 'Tạm được', 'Tốt', 'Tuyệt vời']

/** Stars plus a comment for a completed stay; a review sent earlier (409) counts as done too. */
export default function ReviewForm({ bookingId, onDone, onClose }: { bookingId: number; onDone: () => void; onClose: () => void }) {
  const [rating, setRating] = useState(5)
  const [comment, setComment] = useState('')
  const send = useMutation({
    mutationFn: () => apiFetch('/reviews', { method: 'POST', json: { bookingId, rating, comment } }),
    onSuccess: onDone,
    onError: (e) => {
      if (e instanceof ApiError && e.code === 'REVIEW_EXISTS') onDone()
    },
  })
  function submit(e: FormEvent) {
    e.preventDefault()
    send.mutate()
  }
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
        <span className="text-sm font-semibold text-navy-900">{RATING_WORDS[rating - 1]}</span>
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
        <Button type="submit" disabled={send.isPending || !comment.trim()}>
          {send.isPending ? 'Đang gửi...' : 'Gửi đánh giá'}
        </Button>
      </div>
    </form>
  )
}
