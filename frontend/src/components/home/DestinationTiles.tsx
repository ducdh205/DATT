import { cx } from '../../lib/cx'
import { DESTINATIONS } from '../../lib/destinations'
import SafeImage from '../SafeImage'

/** The 8 provinces as photo tiles; clicking the selected one again clears the filter. */
export default function DestinationTiles({ selected, onSelect }: { selected?: string; onSelect: (province: string | undefined) => void }) {
  return (
    <section>
      <h2 className="mb-3 font-display text-2xl font-bold text-navy-900">Điểm đến nổi bật</h2>
      <div role="group" aria-label="Điểm đến" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {DESTINATIONS.map((d) => {
          const on = selected === d.province
          return (
            <button
              key={d.province}
              type="button"
              aria-pressed={on}
              onClick={() => onSelect(on ? undefined : d.province)}
              className={cx('group relative overflow-hidden rounded-2xl text-left ring-offset-2 transition', on ? 'ring-2 ring-ocean-500' : 'hover:shadow-lg')}
            >
              <SafeImage src={d.image} alt="" className="h-28 transition-transform duration-300 group-hover:scale-105 sm:h-32" />
              <span className="absolute inset-0 bg-gradient-to-t from-navy-900/85 via-navy-900/20 to-transparent" />
              <span className="absolute inset-x-3 bottom-2 text-white">
                <span className="block font-semibold">{d.province}</span>
                <span className="block truncate text-xs text-mist-100/85">{d.tagline}</span>
              </span>
            </button>
          )
        })}
      </div>
    </section>
  )
}
