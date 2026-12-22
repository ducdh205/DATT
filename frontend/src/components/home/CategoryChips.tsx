import { CalendarHeart, Plus, type LucideIcon } from 'lucide-react'
import { useState } from 'react'
import { AMENITY_ICONS } from '../../lib/amenityIcons'
import { cx } from '../../lib/cx'
import { CATEGORIES } from '../../lib/destinations'
import type { RoomFilters } from '../../lib/filters'
import { AMENITY_LABELS } from '../../lib/format'
import type { AmenityCode } from '../../lib/types'
import { nextWeekend } from '../../lib/stay'

const QUICK = CATEGORIES.map((c) => c.amenity)
const OTHERS = (Object.keys(AMENITY_LABELS) as AmenityCode[]).filter((code) => !QUICK.includes(code))

function Chip({ icon: Icon, label, on, onClick }: { icon: LucideIcon; label: string; on: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cx(
        'inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-sm font-medium transition-colors',
        on ? 'bg-navy-900 text-white' : 'bg-mist-100 text-navy-900 hover:bg-mist-300/50',
      )}
    >
      <Icon aria-hidden className="size-4" strokeWidth={1.8} />
      {label}
    </button>
  )
}

/** One-tap filters: this weekend, then amenities. The less used amenities stay behind "Thêm" unless they are on. */
export default function CategoryChips({
  filters,
  onStay,
  onToggle,
}: {
  filters: RoomFilters
  onStay: (stay: Pick<RoomFilters, 'checkIn' | 'checkOut'>) => void
  onToggle: (code: AmenityCode) => void
}) {
  const [all, setAll] = useState(false)
  const selected = filters.amenities ?? []
  const weekend = nextWeekend()
  const weekendOn = filters.checkIn === weekend.checkIn && filters.checkOut === weekend.checkOut
  const others = OTHERS.filter((code) => all || selected.includes(code))

  return (
    <div
      role="group"
      aria-label="Lọc nhanh"
      className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0"
    >
      <Chip
        icon={CalendarHeart}
        label="Cuối tuần này"
        on={weekendOn}
        onClick={() => onStay(weekendOn ? { checkIn: undefined, checkOut: undefined } : weekend)}
      />
      <span aria-hidden className="my-1.5 w-px shrink-0 bg-silver-200" />
      {CATEGORIES.map((c) => (
        <Chip key={c.amenity} icon={c.icon} label={c.label} on={selected.includes(c.amenity)} onClick={() => onToggle(c.amenity)} />
      ))}
      {others.map((code) => (
        <Chip key={code} icon={AMENITY_ICONS[code]} label={AMENITY_LABELS[code]} on={selected.includes(code)} onClick={() => onToggle(code)} />
      ))}
      {!all && others.length < OTHERS.length && (
        <button
          type="button"
          onClick={() => setAll(true)}
          className="inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-2 text-sm font-semibold text-ocean-500 hover:bg-mist-100"
        >
          <Plus aria-hidden className="size-4" strokeWidth={2} />
          Tiện ích khác
        </button>
      )}
    </div>
  )
}
