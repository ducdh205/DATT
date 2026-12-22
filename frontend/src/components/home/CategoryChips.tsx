import { cx } from '../../lib/cx'
import { CATEGORIES } from '../../lib/destinations'
import type { AmenityCode } from '../../lib/types'

/** Quick amenity filters with icons; each click updates the search at once. */
export default function CategoryChips({ selected, onToggle }: { selected: AmenityCode[]; onToggle: (code: AmenityCode) => void }) {
  return (
    <div role="group" aria-label="Danh mục" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0">
      {CATEGORIES.map((c) => {
        const on = selected.includes(c.amenity)
        return (
          <button
            key={c.amenity}
            type="button"
            aria-pressed={on}
            onClick={() => onToggle(c.amenity)}
            className={cx(
              'inline-flex shrink-0 items-center gap-1.5 rounded-full px-4 py-2 text-sm font-medium transition-colors',
              on ? 'bg-navy-900 text-white' : 'bg-mist-100 text-navy-900 hover:bg-mist-300/50',
            )}
          >
            <c.icon aria-hidden className="size-4" strokeWidth={1.8} />
            {c.label}
          </button>
        )
      })}
    </div>
  )
}
