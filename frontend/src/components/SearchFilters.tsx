import { Search } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { cx } from '../lib/cx'
import type { RoomFilters } from '../lib/filters'
import { AMENITY_LABELS, PROVINCES, formatVnd } from '../lib/format'
import type { AmenityCode } from '../lib/types'
import { Button, Field, Input, Select } from './ui'

/** Price ranges per night as "min-max" (either side may be empty). */
const PRICE_RANGES: { value: string; label: string }[] = [
  { value: '', label: 'Mọi mức giá' },
  { value: '-500000', label: 'Dưới 500.000đ' },
  { value: '-1000000', label: 'Dưới 1 triệu' },
  { value: '1000000-2000000', label: '1 – 2 triệu' },
  { value: '2000000-', label: 'Trên 2 triệu' },
]

const priceValue = (f: RoomFilters) => (f.minPrice || f.maxPrice ? `${f.minPrice ?? ''}-${f.maxPrice ?? ''}` : '')

/** Label for a range that came from the URL and is not one of the presets. */
function customLabel(f: RoomFilters): string {
  if (f.minPrice && f.maxPrice) return `${formatVnd(f.minPrice)} – ${formatVnd(f.maxPrice)}`
  return f.minPrice ? `Từ ${formatVnd(f.minPrice)}` : `Dưới ${formatVnd(f.maxPrice)}`
}

export default function SearchFilters({ initial, onSearch }: { initial: RoomFilters; onSearch: (f: RoomFilters) => void }) {
  const [f, setF] = useState<RoomFilters>(initial)
  const set = (k: keyof RoomFilters) => (e: { target: { value: string } }) => setF((p) => ({ ...p, [k]: e.target.value }))
  const setPrice = (value: string) => {
    const [min, max] = value.split('-')
    setF((p) => ({ ...p, minPrice: min || undefined, maxPrice: max || undefined }))
  }
  const toggle = (code: AmenityCode) =>
    setF((p) => {
      const cur = p.amenities ?? []
      return { ...p, amenities: cur.includes(code) ? cur.filter((c) => c !== code) : [...cur, code] }
    })
  const datesInvalid = !!f.checkIn && !!f.checkOut && f.checkOut <= f.checkIn
  const price = priceValue(f)
  const isPreset = PRICE_RANGES.some((r) => r.value === price)

  function submit(e: FormEvent) {
    e.preventDefault()
    if (!datesInvalid) onSearch(f)
  }

  return (
    <form onSubmit={submit} aria-label="Bộ lọc tìm phòng" className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <div className="col-span-2 lg:col-span-1">
          <Field label="Tỉnh/thành">
            <Select value={f.province ?? ''} onChange={set('province')}>
              <option value="">Tất cả</option>
              {PROVINCES.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </Select>
          </Field>
        </div>
        <Field label="Nhận phòng">
          <Input type="date" value={f.checkIn ?? ''} onChange={set('checkIn')} />
        </Field>
        <Field label="Trả phòng">
          <Input type="date" value={f.checkOut ?? ''} min={f.checkIn} onChange={set('checkOut')} />
        </Field>
        <Field label="Số khách">
          <Input type="number" min={1} max={50} placeholder="2" value={f.guests ?? ''} onChange={set('guests')} />
        </Field>
        <Field label="Giá mỗi đêm">
          <Select value={price} onChange={(e) => setPrice(e.target.value)}>
            {PRICE_RANGES.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
            {!isPreset && <option value={price}>{customLabel(f)}</option>}
          </Select>
        </Field>
      </div>
      <fieldset>
        <legend className="mb-2 text-sm font-medium text-ink">Tiện ích</legend>
        <div className="flex flex-wrap gap-2">
          {(Object.keys(AMENITY_LABELS) as AmenityCode[]).map((code) => {
            const on = f.amenities?.includes(code)
            return (
              <button
                type="button"
                key={code}
                aria-pressed={on}
                onClick={() => toggle(code)}
                className={cx(
                  'rounded-full border px-3 py-1.5 text-xs font-medium transition-colors',
                  on ? 'border-navy-900 bg-navy-900 text-white' : 'border-silver-200 text-muted hover:bg-mist-100',
                )}
              >
                {AMENITY_LABELS[code]}
              </button>
            )
          })}
        </div>
      </fieldset>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={datesInvalid} className="w-full sm:w-auto">
          <Search aria-hidden className="size-4" strokeWidth={1.8} />
          Tìm phòng
        </Button>
        {datesInvalid && <span className="text-sm text-rose-700">Ngày trả phòng phải sau ngày nhận phòng.</span>}
      </div>
    </form>
  )
}
