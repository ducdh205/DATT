import { useEffect, useState } from 'react'
import { formatVnd } from '../../lib/format'
import type { Room } from '../../lib/types'

/** Phones and tablets: the chosen room's price and a way to the booking box, always in reach. Away while that box or the footer shows. */
export default function MobileBookingBar({ room, onBook }: { room: Room; onBook: () => void }) {
  const [hidden, setHidden] = useState(false)
  useEffect(() => {
    const visible = new Set<Element>()
    // The bottom quarter of the screen does not count: a sliver of the box is no reason to go.
    const observer = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) visible.add(e.target)
          else visible.delete(e.target)
        }
        setHidden(visible.size > 0)
      },
      { rootMargin: '0px 0px -25% 0px' },
    )
    for (const el of [document.getElementById('booking'), document.querySelector('footer')]) if (el) observer.observe(el)
    return () => observer.disconnect()
  }, [])

  if (hidden) return null
  // The right padding leaves room for the Đức button, which floats in that corner.
  return (
    <div className="fixed inset-x-0 bottom-0 z-30 flex items-center gap-3 border-t border-line bg-white/95 py-3 pl-4 pr-20 shadow-[0_-6px_20px_-8px_rgba(11,42,91,0.2)] backdrop-blur sm:pr-60 lg:hidden">
      <div className="min-w-0 flex-1">
        <p className="whitespace-nowrap">
          <b className="text-navy-900">{formatVnd(room.pricePerNight)}</b>
          <span className="text-xs text-muted"> / đêm</span>
        </p>
        <p className="truncate text-xs text-muted">{room.name}</p>
      </div>
      <button type="button" onClick={onBook} className="shrink-0 rounded-xl bg-navy-900 px-5 py-3 text-sm font-semibold text-white hover:bg-navy-700">
        Chọn ngày
      </button>
    </div>
  )
}
