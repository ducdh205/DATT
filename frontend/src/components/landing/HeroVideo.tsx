import { Pause, Play } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { cx } from '../../lib/cx'

const POSTER = '/media/hero-poster.jpg'

/** The film to load, or null when a still photo serves the visitor better (reduced motion, data saver, slow network). */
function pickFilm(): string | null {
  const { connection } = navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return null
  if (connection?.saveData || /2g|3g/.test(connection?.effectiveType ?? '')) return null
  return window.matchMedia?.('(max-width: 640px)').matches ? '/media/hero-mobile.mp4' : '/media/hero.mp4'
}

/**
 * Hero background: a short silent film on a loop (made by scripts/hero-film). Its first frame shows at once as
 * a photo; the film is fetched after the page has loaded and fades in over the photo.
 */
export default function HeroVideo() {
  const ref = useRef<HTMLVideoElement>(null)
  const [film, setFilm] = useState<string | null>(null)
  const [started, setStarted] = useState(false)
  const [playing, setPlaying] = useState(false)

  useEffect(() => {
    const load = () => setFilm(pickFilm())
    if (document.readyState === 'complete') return load()
    window.addEventListener('load', load, { once: true })
    return () => window.removeEventListener('load', load)
  }, [])

  // Refused autoplay (iOS low-power mode) is fine: the photo stays and the button starts the film.
  const start = () => ref.current?.play()?.catch(() => {})

  useEffect(() => {
    if (film) void start()
  }, [film])

  return (
    <>
      <img src={POSTER} alt="" aria-hidden fetchPriority="high" className="absolute inset-0 -z-10 size-full object-cover" />
      {film && (
        <>
          <video
            ref={ref}
            src={film}
            aria-hidden
            muted
            loop
            playsInline
            disablePictureInPicture
            onPlaying={() => setStarted(true)}
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            onError={() => setFilm(null)}
            className={cx('absolute inset-0 -z-10 size-full object-cover transition-opacity duration-700', started ? 'opacity-100' : 'opacity-0')}
          />
          {/* Bottom left: the bottom right corner belongs to Đức's chat button. */}
          <button
            type="button"
            aria-label={playing ? 'Tạm dừng video nền' : 'Chạy video nền'}
            onClick={() => (playing ? ref.current?.pause() : void start())}
            className="absolute bottom-5 left-4 z-10 flex size-10 items-center justify-center rounded-full border border-white/40 bg-navy-900/35 text-white backdrop-blur-md transition-colors hover:bg-white/20 sm:bottom-10 sm:left-10"
          >
            {playing ? <Pause aria-hidden className="size-4" strokeWidth={1.8} /> : <Play aria-hidden className="size-4" strokeWidth={1.8} />}
          </button>
        </>
      )}
    </>
  )
}
