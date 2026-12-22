import { DESTINATIONS } from '../../lib/destinations'

const PHOTO = DESTINATIONS.find((d) => d.province === 'Ninh Bình')!.image.replace('w=800', 'w=1800')

/** Full-width photo band with the brand promise. */
export default function QuoteBand() {
  return (
    <section
      className="parallax relative isolate flex h-[300px] sm:h-[360px] items-center justify-center bg-navy-900 bg-cover bg-center px-4 text-center text-white"
      style={{ backgroundImage: `url(${PHOTO})` }}
    >
      <div aria-hidden className="absolute inset-0 -z-10 bg-navy-900/75" />
      <figure className="max-w-3xl">
        <span aria-hidden className="block font-display text-6xl leading-none text-mist-300">“</span>
        <blockquote className="text-2xl leading-snug text-balance font-light sm:text-4xl">
          Một căn nhà ấm, một chủ nhà hiếu khách, và cả một vùng đất để khám phá.
        </blockquote>
        <figcaption className="mt-5 text-xs font-semibold uppercase tracking-[0.3em] text-mist-300">HST</figcaption>
      </figure>
    </section>
  )
}
