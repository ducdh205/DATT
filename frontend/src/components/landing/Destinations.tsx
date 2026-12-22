import { Link } from 'react-router-dom'
import { cx } from '../../lib/cx'
import { DESTINATIONS } from '../../lib/destinations'
import { searchHref } from '../../lib/filters'
import Reveal from '../Reveal'
import SafeImage from '../SafeImage'
import Eyebrow from './Eyebrow'

/** Tile spans for the mosaic: the big tile goes first, then six small and one wide fill 12 cells of a 4-column grid with no holes. */
const SPAN: Record<string, string> = {
  'Đà Lạt': 'order-first col-span-2 row-span-2',
  'Phú Quốc': 'col-span-2',
}

/** The 8 provinces as a photo mosaic; each opens the search page filtered to that province. */
export default function Destinations() {
  return (
    <section className="mx-auto max-w-6xl px-4 py-14 sm:py-24">
      <Reveal className="text-center">
        <Eyebrow>Điểm đến</Eyebrow>
        <h2 className="mt-3.5 font-display text-3xl text-navy-900 sm:text-[42px]">Bạn muốn đi đâu?</h2>
        <p className="mt-2 text-muted">Tám vùng đất, mỗi nơi một nhịp sống riêng.</p>
      </Reveal>
      <div
        role="group"
        aria-label="Điểm đến"
        className="mt-8 grid grid-flow-dense auto-rows-[136px] grid-cols-2 gap-3 sm:auto-rows-[220px] sm:mt-11 sm:grid-cols-4 sm:gap-3.5"
      >
        {DESTINATIONS.map((d, i) => {
          const big = d.province === 'Đà Lạt'
          return (
            <Reveal key={d.province} delay={i * 60} className={cx(SPAN[d.province])}>
              <Link to={searchHref({ province: d.province })} className="frame-inset group relative block h-full overflow-hidden rounded">
                <SafeImage
                  src={d.image}
                  alt=""
                  className="h-full [&_img]:transition-transform [&_img]:duration-700 group-hover:[&_img]:scale-105"
                />
                <span className="absolute inset-0 bg-gradient-to-t from-navy-900/85 via-navy-900/10 to-transparent" />
                <span className="absolute inset-x-5 bottom-4 z-10 text-white">
                  <span className={cx('block font-bold', big ? 'text-3xl' : 'text-xl')}>{d.province}</span>
                  <span className="line-clamp-2 text-xs text-mist-100/85">{d.tagline}</span>
                </span>
              </Link>
            </Reveal>
          )
        })}
      </div>
    </section>
  )
}
