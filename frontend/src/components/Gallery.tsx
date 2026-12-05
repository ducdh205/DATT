import { Images } from 'lucide-react'
import { useState } from 'react'
import { cx } from '../lib/cx'
import Lightbox from './Lightbox'
import SafeImage from './SafeImage'

const TILES = 5

function CountBadge({ total, className }: { total: number; className?: string }) {
  return (
    <span
      aria-label={`${total} ảnh`}
      className={cx('absolute bottom-3 right-3 flex items-center gap-1.5 rounded-full bg-navy-950/70 px-3 py-1 text-sm font-semibold text-white', className)}
    >
      <Images aria-hidden className="size-4" strokeWidth={1.8} />
      {total}
    </span>
  )
}

/**
 * 1 large + 4 small photos on desktop, the first photo only on phones; a navy placeholder when there are none.
 * Every tile opens the lightbox at that photo; a count badge says how many photos there are in all.
 */
export default function Gallery({ images, name }: { images: string[]; name: string }) {
  const [open, setOpen] = useState<number | null>(null)
  if (images.length === 0) return <SafeImage alt={name} className="h-64 rounded-3xl sm:h-96" />
  const total = images.length
  return (
    <>
      <div className="grid h-64 gap-2 overflow-hidden rounded-3xl sm:h-96 sm:grid-cols-4 sm:grid-rows-2">
        {images.slice(0, TILES).map((url, i) => (
          <button
            key={url}
            type="button"
            aria-label={`Xem ảnh ${i + 1}`}
            onClick={() => setOpen(i)}
            className={cx('group relative h-full overflow-hidden', i === 0 ? 'sm:col-span-2 sm:row-span-2' : 'hidden sm:block')}
          >
            <SafeImage src={url} alt={`${name}, ảnh ${i + 1}`} className="h-full transition-transform duration-300 group-hover:scale-[1.02]" />
            {i === 0 && total > 1 && <CountBadge total={total} className="sm:hidden" />}
            {i === TILES - 1 && total > TILES && <CountBadge total={total} className="hidden sm:flex" />}
          </button>
        ))}
      </div>
      <Lightbox images={images} name={name} index={open} onClose={() => setOpen(null)} />
    </>
  )
}
