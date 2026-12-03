import { cx } from '../components/ui'

export default function FeedbackButtons({ value, onRate }: { value?: 1 | -1; onRate: (rating: 1 | -1) => void }) {
  const btn = (rating: 1 | -1, label: string, icon: string) => (
    <button
      type="button"
      aria-label={label}
      aria-pressed={value === rating}
      onClick={() => onRate(rating)}
      className={cx('rounded px-1.5 py-0.5 text-sm', value === rating ? 'bg-teal-100' : 'opacity-60 hover:bg-slate-100 hover:opacity-100')}
    >
      {icon}
    </button>
  )
  return (
    <div className="mt-1 flex gap-1">
      {btn(1, 'Câu trả lời hữu ích', '👍')}
      {btn(-1, 'Câu trả lời chưa tốt', '👎')}
    </div>
  )
}
