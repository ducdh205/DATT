import { useEffect, useState } from 'react'
import { cx } from '../lib/cx'

/** Chờ lâu hơn chừng này thì giải thích, để khách biết Đức vẫn đang làm chứ không bị treo. */
const SLOW_MS = 8000
const SLOW_TEXT = 'Đang có nhiều người hỏi nên câu này có thể mất tới một phút. Bạn cứ chờ, hoặc bấm nút Dừng bên dưới.'

/** Ba chấm và dòng chữ nói Đức đang làm gì, trong lúc chờ câu trả lời. */
export default function WaitingStatus({ text, className }: { text: string; className?: string }) {
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), SLOW_MS)
    return () => clearTimeout(timer)
  }, [])
  return (
    <div className={cx('text-xs text-muted', className)} role="status">
      <p className="flex items-center gap-2">
        <span aria-hidden className="flex gap-1">
          {[0, 1, 2].map((i) => (
            <span key={i} className="chat-typing-dot size-1.5 rounded-full bg-ocean-500/60" style={{ animationDelay: `${i * 0.15}s` }} />
          ))}
        </span>
        {text}
      </p>
      {slow && <p className="mt-1">{SLOW_TEXT}</p>}
    </div>
  )
}
