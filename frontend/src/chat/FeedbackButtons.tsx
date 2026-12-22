import { ThumbsDown, ThumbsUp, type LucideIcon } from 'lucide-react'
import { cx } from '../lib/cx'

export default function FeedbackButtons({ value, onRate }: { value?: 1 | -1; onRate: (rating: 1 | -1) => void }) {
  const btn = (rating: 1 | -1, label: string, Icon: LucideIcon) => (
    <button
      type="button"
      aria-label={label}
      aria-pressed={value === rating}
      onClick={() => onRate(rating)}
      className={cx('rounded-lg p-1', value === rating ? 'bg-mist-100 text-navy-900' : 'text-faint hover:bg-mist-100 hover:text-navy-900')}
    >
      <Icon aria-hidden className="size-3.5" strokeWidth={1.8} />
    </button>
  )
  return (
    <div className="mt-1 flex items-center gap-1">
      {btn(1, 'Câu trả lời hữu ích', ThumbsUp)}
      {btn(-1, 'Câu trả lời chưa tốt', ThumbsDown)}
      {value && <span className="chat-msg-in text-[11px] text-faint">Cảm ơn bạn!</span>}
    </div>
  )
}
