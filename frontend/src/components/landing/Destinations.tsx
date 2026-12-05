import { Link } from 'react-router-dom'
import { DESTINATIONS } from '../../lib/destinations'
import { searchHref } from '../../lib/filters'
import Reveal from '../Reveal'
import SafeImage from '../SafeImage'

/** The 8 provinces as photo tiles; each opens the search page filtered to that province. */
export default function Destinations() {
  return (
    <section className="mx-auto max-w-6xl px-4 py-16 sm:py-20">
      <Reveal>
        <h2 className="font-display text-3xl text-navy-900 sm:text-4xl">Bạn muốn đi đâu?</h2>
        <p className="mt-2 text-muted">Tám điểm đến, từ cao nguyên đá đến đảo ngọc.</p>
      </Reveal>
      <div role="group" aria-label="Điểm đến" className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
        {DESTINATIONS.map((d, i) => (
          <Reveal key={d.province} delay={i * 70}>
            <Link to={searchHref({ province: d.province })} className="group relative block overflow-hidden rounded-2xl">
              <SafeImage
                src={d.image}
                alt=""
                className="h-40 sm:h-56 [&_img]:transition-transform [&_img]:duration-500 group-hover:[&_img]:scale-105"
              />
              <span className="absolute inset-0 bg-gradient-to-t from-navy-900/85 via-navy-900/15 to-transparent" />
              <span className="absolute inset-x-3 bottom-3 text-white">
                <span className="block text-lg font-bold">{d.province}</span>
                <span className="block truncate text-xs text-mist-100/85">{d.tagline}</span>
              </span>
            </Link>
          </Reveal>
        ))}
      </div>
    </section>
  )
}
