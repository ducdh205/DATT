import { useState } from 'react'
import { AMENITY_ICONS } from '../../lib/amenityIcons'
import { AMENITY_LABELS } from '../../lib/format'
import type { AmenityCode } from '../../lib/types'

const SHOWN = 8

/** Every amenity of the homestay's open rooms with its icon, 8 at first, the rest behind "Hiển thị thêm". */
export default function AmenityGrid({ codes }: { codes: AmenityCode[] }) {
  const [all, setAll] = useState(false)
  if (codes.length === 0) return null
  const shown = all ? codes : codes.slice(0, SHOWN)
  return (
    <div className="space-y-4">
      <ul aria-label="Tiện ích" className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3 lg:grid-cols-4">
        {shown.map((a) => {
          const Icon = AMENITY_ICONS[a]
          return (
            <li key={a} className="flex items-center gap-3 text-ink">
              {Icon && <Icon aria-hidden className="size-6 shrink-0 text-navy-700" strokeWidth={1.6} />}
              {AMENITY_LABELS[a] ?? a}
            </li>
          )
        })}
      </ul>
      {codes.length > SHOWN && (
        <button type="button" onClick={() => setAll((v) => !v)} className="text-sm font-semibold text-ocean-500 underline-offset-2 hover:underline">
          {all ? 'Thu gọn' : 'Hiển thị thêm'}
        </button>
      )}
    </div>
  )
}
