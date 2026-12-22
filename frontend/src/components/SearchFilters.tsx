import { useState, type ReactNode } from 'react'
import type { RoomFilters } from '../lib/filters'
import { cx } from '../lib/cx'
import { PROVINCES, addDays, formatVnd, todayVn } from '../lib/format'
import { LAST_DATE, checkOutFor, stayProblem } from '../lib/stay'
import GuestStepper from './home/GuestStepper'
import { DateInput } from './ui'

/** Price ranges per night as "min-max" (either side may be empty). */
const PRICE_RANGES: { value: string; label: string }[] = [
  { value: '', label: 'Mọi mức giá' },
  { value: '-500000', label: 'Dưới 500.000đ' },
  { value: '-1000000', label: 'Dưới 1 triệu' },
  { value: '1000000-2000000', label: '1 – 2 triệu' },
  { value: '2000000-', label: 'Trên 2 triệu' },
]

const priceValue = (f: RoomFilters) => (f.minPrice || f.maxPrice ? `${f.minPrice ?? ''}-${f.maxPrice ?? ''}` : '')

/** The chosen price range in words (also for a range from the URL that is not one of the presets). */
export function priceLabel(f: RoomFilters): string {
  const preset = PRICE_RANGES.find((r) => r.value === priceValue(f))
  if (preset) return preset.label
  if (f.minPrice && f.maxPrice) return `${formatVnd(f.minPrice)} – ${formatVnd(f.maxPrice)}`
  return f.minPrice ? `Từ ${formatVnd(f.minPrice)}` : `Dưới ${formatVnd(f.maxPrice)}`
}

const control = 'w-full bg-transparent text-base sm:text-sm font-medium text-ink focus:outline-none'

/** Bề ngang một ô khi bộ lọc xếp hai cột (điện thoại). 'half-or-full': màn 320px thì chiếm cả hàng, kẻo cắt chữ. */
const WIDTHS = {
  half: '',
  'half-or-full': 'max-[359px]:col-span-2',
  full: 'col-span-2 lg:col-span-1',
}

function Slot({ label, width = 'half', children }: { label: string; width?: keyof typeof WIDTHS; children: ReactNode }) {
  return (
    <div className={cx('bg-white px-4 py-2.5 focus-within:bg-mist-100', WIDTHS[width])}>
      <span aria-hidden className="block text-xs font-medium text-muted">
        {label}
      </span>
      <div className="flex min-h-7 items-center *:w-full">{children}</div>
    </div>
  )
}

/**
 * Place, dates, guests and price in one bar. Every change searches at once; only dates that do not make a
 * valid stay yet are kept here, with a hint, until they do.
 */
export default function SearchFilters({ filters, onChange }: { filters: RoomFilters; onChange: (patch: Partial<RoomFilters>) => void }) {
  const { checkIn = '', checkOut = '' } = filters
  const applied = `${checkIn}|${checkOut}`
  const [draft, setDraft] = useState<{ checkIn: string; checkOut: string; applied: string } | null>(null)
  // A draft belongs to the dates it started from: it is dropped when they change elsewhere (Back, "Cuối tuần này").
  const dates = draft?.applied === applied ? draft : { checkIn, checkOut }
  const problem = stayProblem(dates.checkIn, dates.checkOut)
  const price = priceValue(filters)
  // Shown at once, so quick taps on + all count even while the URL catches up.
  const [guests, setGuests] = useState(filters.guests ?? '')
  const [guestsInUrl, setGuestsInUrl] = useState(filters.guests)
  if (guestsInUrl !== filters.guests) {
    setGuestsInUrl(filters.guests)
    setGuests(filters.guests ?? '')
  }

  function changeDates(nextIn: string, nextOut: string) {
    if (stayProblem(nextIn, nextOut)) return setDraft({ checkIn: nextIn, checkOut: nextOut, applied })
    setDraft(null)
    onChange({ checkIn: nextIn, checkOut: nextOut })
  }

  function changePrice(value: string) {
    const [min, max] = value.split('-')
    onChange({ minPrice: min || undefined, maxPrice: max || undefined })
  }

  return (
    <form onSubmit={(e) => e.preventDefault()} aria-label="Bộ lọc tìm phòng">
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-line bg-line shadow-[0_4px_20px_-8px_rgba(11,42,91,0.12)] lg:grid-cols-5">
        <Slot label="Điểm đến" width="full">
          <select aria-label="Điểm đến" value={filters.province ?? ''} onChange={(e) => onChange({ province: e.target.value })} className={`${control} -ml-1`}>
            <option value="">Tất cả</option>
            {PROVINCES.map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
        </Slot>
        <Slot label="Nhận phòng">
          <DateInput
            bare
            aria-label="Nhận phòng"
            value={dates.checkIn}
            min={todayVn()}
            max={LAST_DATE}
            onChange={(e) => changeDates(e.target.value, checkOutFor(e.target.value, dates.checkOut))}
            className={control}
          />
        </Slot>
        <Slot label="Trả phòng">
          <DateInput
            bare
            aria-label="Trả phòng"
            value={dates.checkOut}
            min={addDays(dates.checkIn || todayVn(), 1)}
            max={LAST_DATE}
            onChange={(e) => changeDates(dates.checkIn, e.target.value)}
            className={control}
          />
        </Slot>
        <Slot label="Số khách" width="half-or-full">
          <GuestStepper
            value={guests}
            onChange={(v) => {
              setGuests(v)
              onChange({ guests: v })
            }}
          />
        </Slot>
        <Slot label="Giá mỗi đêm" width="half-or-full">
          <select aria-label="Giá mỗi đêm" value={price} onChange={(e) => changePrice(e.target.value)} className={`${control} -ml-1`}>
            {PRICE_RANGES.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
            {!PRICE_RANGES.some((r) => r.value === price) && <option value={price}>{priceLabel(filters)}</option>}
          </select>
        </Slot>
      </div>
      {problem && (
        <p role="alert" className="mt-2 text-sm text-rose-700">
          {problem}
        </p>
      )}
    </form>
  )
}
