import { useState } from 'react'
import { cx } from '../../lib/cx'

/** Text cut to a few lines (`clamp`, a line-clamp class) with "Xem thêm" when it is longer than `max` characters. */
export default function ClampText({ text, max, clamp, className }: { text: string; max: number; clamp: string; className?: string }) {
  const [open, setOpen] = useState(false)
  const long = text.length > max
  return (
    <div>
      <p className={cx('whitespace-pre-line leading-relaxed text-ink [overflow-wrap:anywhere]', className, long && !open && clamp)}>{text}</p>
      {long && (
        <button type="button" onClick={() => setOpen((v) => !v)} className="mt-1 text-sm font-semibold text-ocean-500 hover:underline">
          {open ? 'Thu gọn' : 'Xem thêm'}
        </button>
      )}
    </div>
  )
}
