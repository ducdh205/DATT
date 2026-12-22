import { useEffect, useState, type ReactNode } from 'react'

const KEY = 'hst.intro'
/** A little longer than the CSS animations of `.intro` and of the hero lines that wait for it (index.css). */
const DURATION_MS = 2100
const SKIP_ON = ['pointerdown', 'keydown', 'wheel', 'touchmove'] as const

function shouldShow(): boolean {
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return false
  try {
    return !sessionStorage.getItem(KEY)
  } catch {
    return true
  }
}

/** The opening: HST on deep blue, then the water sinks and uncovers the hero. Once per browser session, skipped by any input. */
export default function IntroCurtain() {
  const [show, setShow] = useState(shouldShow)

  useEffect(() => {
    if (!show) return
    try {
      sessionStorage.setItem(KEY, '1')
    } catch {
      /* storage unavailable: the intro shows again next time */
    }
    const close = () => setShow(false)
    const timer = setTimeout(close, DURATION_MS)
    SKIP_ON.forEach((e) => window.addEventListener(e, close, { passive: true }))
    return () => {
      clearTimeout(timer)
      SKIP_ON.forEach((e) => window.removeEventListener(e, close))
    }
  }, [show])

  if (!show) return null
  return (
    <div aria-hidden className="intro pointer-events-none fixed inset-0 z-50 overflow-hidden">
      <IntroWater className="intro-water-back text-ocean-500" />
      <IntroWater className="intro-water text-navy-900">
        <p className="intro-logo font-display text-6xl text-white sm:text-8xl">
          HS<span className="text-mist-300">T</span>
        </p>
      </IntroWater>
    </div>
  )
}

/** One sheet of water covering the screen, with a wave along its top edge. */
function IntroWater({ className, children }: { className: string; children?: ReactNode }) {
  return (
    <div className={`pointer-events-auto absolute inset-0 flex items-center justify-center bg-current ${className}`}>
      <svg className="absolute bottom-full left-0 -mb-px h-16 w-[200%] sm:h-24" viewBox="0 0 2400 100" preserveAspectRatio="none">
        <path fill="currentColor" d="M0 101V50Q150 0 300 50T600 50T900 50T1200 50T1500 50T1800 50T2100 50T2400 50V101Z" />
      </svg>
      {children}
    </div>
  )
}
