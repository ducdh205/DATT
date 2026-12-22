import { MessageCircleQuestion } from 'lucide-react'
import { useEffect, useRef, useState, type MouseEvent } from 'react'
import { cx } from '../../lib/cx'

export type NavSection = { id: string; label: string }

const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false

/** A section counts as gone once only this much of it is left under the bar. */
const HEADING_ROOM = 40

/**
 * The page's section links, stuck under the site header while scrolling. The topmost section on
 * screen is underlined. The ask button on the right opens Đức.
 */
export default function SectionNav({ sections, onAsk }: { sections: NavSection[]; onAsk: () => void }) {
  const [active, setActive] = useState(sections[0]?.id)
  const [top, setTop] = useState(0)
  const [stickyHeight, setStickyHeight] = useState(0)
  const bar = useRef<HTMLDivElement>(null)

  // Stick right under the site header, whatever its height (it wraps on small screens, and changes on
  // login/logout). Header + nav height goes to --detail-sticky, which section headings (scroll-margin)
  // and the booking card (sticky top) use to stay clear of both.
  useEffect(() => {
    const header = document.querySelector('header')
    const root = document.documentElement
    const measure = () => {
      const h = header?.offsetHeight ?? 0
      setTop(h)
      const sticky = h + (bar.current?.offsetHeight ?? 0)
      setStickyHeight(sticky)
      root.style.setProperty('--detail-sticky', `${sticky}px`)
    }
    measure()
    window.addEventListener('resize', measure)
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure)
    for (const el of [header, bar.current]) if (el) observer?.observe(el)
    return () => {
      window.removeEventListener('resize', measure)
      observer?.disconnect()
      root.style.removeProperty('--detail-sticky')
    }
  }, [])

  // The current section is the topmost one still showing under the bar. Looking at the middle of the screen instead
  // skipped short sections: a click on "Giới thiệu" put its three lines at the top and "Chính sách" in the middle.
  const ids = sections.map((s) => s.id).join(',')
  useEffect(() => {
    const order = ids.split(',')
    const visible = new Set<string>()
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) visible.add(entry.target.id)
          else visible.delete(entry.target.id)
        }
        const topmost = order.find((id) => visible.has(id))
        if (topmost) setActive(topmost)
      },
      { rootMargin: `-${stickyHeight + HEADING_ROOM}px 0px -30% 0px` },
    )
    for (const id of order) {
      const el = document.getElementById(id)
      if (el) observer.observe(el)
    }
    return () => observer.disconnect()
  }, [ids, stickyHeight])

  const jump = (e: MouseEvent<HTMLAnchorElement>, id: string) => {
    const el = document.getElementById(id)
    if (!el) return
    e.preventDefault()
    el.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'start' })
    setActive(id)
  }

  return (
    <div ref={bar} data-section-nav style={{ top }} className="sticky z-20 -mx-4 border-b border-line bg-canvas/95 px-4 backdrop-blur">
      <div className="flex items-center gap-4">
        <nav aria-label="Mục trên trang" className="-mb-px flex flex-1 gap-6 overflow-x-auto">
          {sections.map((s) => (
            <a
              key={s.id}
              href={`#${s.id}`}
              aria-current={active === s.id ? 'true' : undefined}
              onClick={(e) => jump(e, s.id)}
              className={cx(
                'shrink-0 whitespace-nowrap border-b-2 py-4 text-sm font-medium transition-colors',
                active === s.id ? 'border-ocean-500 text-navy-900' : 'border-transparent text-muted hover:text-navy-900',
              )}
            >
              {s.label}
            </a>
          ))}
        </nav>
        <button
          type="button"
          onClick={onAsk}
          className="hidden shrink-0 items-center gap-2 rounded-xl bg-navy-900 px-4 py-2 text-sm font-semibold text-white hover:bg-navy-700 sm:flex"
        >
          <MessageCircleQuestion aria-hidden className="size-4" strokeWidth={1.8} />
          Hỏi về chỗ này
        </button>
      </div>
    </div>
  )
}
