import { useState } from 'react'
import { AMENITY_ICONS } from '../../lib/amenityIcons'
import { AMENITY_LABELS } from '../../lib/format'
import type { AmenityCode } from '../../lib/types'

const SHOWN = 8

/**
 * Every amenity of the homestay's open rooms with its icon, 8 at first, the rest behind "Hiển thị thêm".
 * One that only some rooms have says how many, so nobody books a room expecting another room's pool.
 */
export default function AmenityGrid({ amenities, roomCount }: { amenities: { code: AmenityCode; rooms: number }[]; roomCount: number }) {
  const [all, setAll] = useState(false)
  if (amenities.length === 0) return null
  const shown = all ? amenities : amenities.slice(0, SHOWN)
  return (
    <div className="space-y-4">
      <ul aria-label="Tiện ích" className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3 lg:grid-cols-4">
        {shown.map(({ code, rooms }) => {
          const Icon = AMENITY_ICONS[code]
          return (
            <li key={code} className="flex items-center gap-3 text-ink">
              {Icon && <Icon aria-hidden className="size-6 shrink-0 text-navy-700" strokeWidth={1.6} />}
              <span>
                {AMENITY_LABELS[code] ?? code}
                {rooms < roomCount && <span className="block text-xs text-muted">{`${rooms}/${roomCount} phòng`}</span>}
              </span>
            </li>
          )
        })}
      </ul>
      {amenities.length > SHOWN && (
        <button type="button" onClick={() => setAll((v) => !v)} className="text-sm font-semibold text-ocean-500 underline-offset-2 hover:underline">
          {all ? 'Thu gọn' : 'Hiển thị thêm'}
        </button>
      )}
    </div>
  )
}
