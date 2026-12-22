import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type TouchEvent } from 'react'
import { cx } from '../lib/cx'

const ARROW = 'absolute top-1/2 flex size-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-navy-900 shadow hover:bg-white'
/** A finger must travel this many pixels sideways to change the photo. */
const SWIPE = 40

/**
 * Photos in a modal <dialog>: the big photo with ‹ ›, a thumbnail strip below, "2 / 23" counter.
 * Open while `index` is a number (the photo to start at). ← → or a swipe move (wrapping), Esc / ✕ / backdrop close.
 */
export default function Lightbox({
  images,
  name,
  index,
  onClose,
}: {
  images: string[]
  name: string
  index: number | null
  onClose: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const strip = useRef<HTMLDivElement>(null)
  const [current, setCurrent] = useState(index ?? 0)
  const open = index !== null
  const total = images.length

  // Open/close the native dialog with `index`; lock page scroll while it is open.
  useEffect(() => {
    const d = dialog.current
    if (!d || !open) return
    setCurrent(index)
    if (!d.open) d.showModal()
    const before = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = before
      if (d.open) d.close()
    }
  }, [open, index])

  useEffect(() => {
    strip.current?.children[current]?.scrollIntoView({ inline: 'center', block: 'nearest' })
  }, [current])

  const go = (step: number) => setCurrent((i) => (i + step + total) % total)

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'ArrowRight') go(1)
    else if (e.key === 'ArrowLeft') go(-1)
  }
  const touchX = useRef<number | null>(null)
  // Two fingers are a pinch-zoom, not a swipe.
  const onTouchStart = (e: TouchEvent) => {
    touchX.current = e.touches.length === 1 ? e.touches[0].clientX : null
  }
  const onTouchEnd = (e: TouchEvent) => {
    if (touchX.current === null || total < 2) return
    const moved = e.changedTouches[0].clientX - touchX.current
    touchX.current = null
    if (Math.abs(moved) > SWIPE) go(moved < 0 ? 1 : -1)
  }
  // A click on the dialog element itself (not its content) is a click on the backdrop.
  const onBackdrop = (e: MouseEvent) => {
    if (e.target === e.currentTarget) onClose()
  }

  return (
    <dialog
      ref={dialog}
      aria-label={`Ảnh của ${name}`}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onKeyDown={onKeyDown}
      onClick={onBackdrop}
      className="m-auto h-dvh max-h-none w-full max-w-none bg-transparent p-0 backdrop:bg-navy-950/80 sm:h-auto sm:w-[min(64rem,94vw)]"
    >
      {/* Phones: the photo takes the whole screen, on a dark ground. Wider: a white frame.
          It is its own element, so only the real backdrop (the dialog itself) closes on click. */}
      {open && total > 0 && (
        <div data-testid="lightbox-frame" className="flex h-full flex-col gap-4 bg-navy-950 pb-4 sm:h-auto sm:rounded-3xl sm:bg-white sm:p-6 sm:shadow-2xl">
          <div className="relative min-h-0 flex-1" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
            <img
              src={images[current]}
              alt={`${name}, ảnh ${current + 1} / ${total}`}
              className="size-full object-contain sm:h-[min(60vh,34rem)] sm:rounded-2xl sm:bg-mist-100"
            />
            <button type="button" aria-label="Đóng" onClick={onClose} className="absolute right-3 top-3 flex size-9 items-center justify-center rounded-full bg-white/90 text-navy-900 shadow hover:bg-white">
              <X aria-hidden className="size-5" strokeWidth={1.8} />
            </button>
            {total > 1 && (
              <>
                <button type="button" aria-label="Ảnh trước" onClick={() => go(-1)} className={cx(ARROW, 'left-3')}>
                  <ChevronLeft aria-hidden className="size-5" strokeWidth={1.8} />
                </button>
                <button type="button" aria-label="Ảnh sau" onClick={() => go(1)} className={cx(ARROW, 'right-3')}>
                  <ChevronRight aria-hidden className="size-5" strokeWidth={1.8} />
                </button>
              </>
            )}
            <p aria-live="polite" className="absolute bottom-3 left-3 rounded-full bg-navy-950/70 px-3 py-1 text-xs font-semibold text-white">
              {current + 1} / {total}
            </p>
          </div>
          {total > 1 && (
            <div ref={strip} className="flex shrink-0 gap-2 overflow-x-auto p-1 max-sm:px-3">
              {images.map((url, i) => (
                <button
                  key={url}
                  type="button"
                  aria-label={`Xem ảnh ${i + 1}`}
                  aria-current={i === current ? 'true' : undefined}
                  onClick={() => setCurrent(i)}
                  className={cx(
                    'h-16 w-24 shrink-0 overflow-hidden rounded-xl transition',
                    i === current ? 'ring-2 ring-ocean-500 ring-offset-2' : 'opacity-70 hover:opacity-100',
                  )}
                >
                  <img src={url} alt="" loading="lazy" className="size-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </dialog>
  )
}
