import { useState, type FormEvent } from 'react'
import { AMENITY_LABELS, PROVINCES } from '../lib/format'
import type { AmenityCode } from '../lib/types'
import { Button, Field, Input, Select } from './ui'

export type RoomFilters = {
  province?: string
  checkIn?: string
  checkOut?: string
  guests?: string
  minPrice?: string
  maxPrice?: string
  amenities?: AmenityCode[]
}

export function filtersToQuery(f: RoomFilters): string {
  const q = new URLSearchParams()
  for (const [k, v] of Object.entries(f)) {
    if (Array.isArray(v)) {
      if (v.length) q.set(k, v.join(','))
    } else if (v) q.set(k, v)
  }
  return q.toString()
}

export default function SearchFilters({ initial, onSearch }: { initial: RoomFilters; onSearch: (f: RoomFilters) => void }) {
  const [f, setF] = useState<RoomFilters>(initial)
  const set = (k: keyof RoomFilters) => (e: { target: { value: string } }) => setF((p) => ({ ...p, [k]: e.target.value }))
  const toggle = (code: AmenityCode) =>
    setF((p) => {
      const cur = p.amenities ?? []
      return { ...p, amenities: cur.includes(code) ? cur.filter((c) => c !== code) : [...cur, code] }
    })
  const datesInvalid = !!f.checkIn && !!f.checkOut && f.checkOut <= f.checkIn

  function submit(e: FormEvent) {
    e.preventDefault()
    if (!datesInvalid) onSearch(f)
  }

  return (
    <form onSubmit={submit} aria-label="Bộ lọc tìm phòng" className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
        <Field label="Tỉnh/thành">
          <Select value={f.province ?? ''} onChange={set('province')}>
            <option value="">Tất cả</option>
            {PROVINCES.map((p) => (
              <option key={p}>{p}</option>
            ))}
          </Select>
        </Field>
        <Field label="Nhận phòng">
          <Input type="date" value={f.checkIn ?? ''} onChange={set('checkIn')} />
        </Field>
        <Field label="Trả phòng">
          <Input type="date" value={f.checkOut ?? ''} min={f.checkIn} onChange={set('checkOut')} />
        </Field>
        <Field label="Số khách">
          <Input type="number" min={1} max={50} value={f.guests ?? ''} onChange={set('guests')} />
        </Field>
        <Field label="Giá từ (đ/đêm)">
          <Input type="number" min={0} step={50000} value={f.minPrice ?? ''} onChange={set('minPrice')} />
        </Field>
        <Field label="Đến (đ/đêm)">
          <Input type="number" min={0} step={50000} value={f.maxPrice ?? ''} onChange={set('maxPrice')} />
        </Field>
      </div>
      <fieldset>
        <legend className="mb-2 text-sm font-medium text-slate-700">Tiện ích</legend>
        <div className="flex flex-wrap gap-2">
          {(Object.keys(AMENITY_LABELS) as AmenityCode[]).map((code) => {
            const on = f.amenities?.includes(code)
            return (
              <button
                type="button"
                key={code}
                aria-pressed={on}
                onClick={() => toggle(code)}
                className={`rounded-full border px-3 py-1 text-xs ${on ? 'border-teal-600 bg-teal-50 text-teal-800' : 'border-slate-300 text-slate-600 hover:bg-slate-50'}`}
              >
                {AMENITY_LABELS[code]}
              </button>
            )
          })}
        </div>
      </fieldset>
      <div className="flex items-center gap-3">
        <Button type="submit" disabled={datesInvalid}>
          Tìm phòng
        </Button>
        {datesInvalid && <span className="text-sm text-rose-700">Ngày trả phòng phải sau ngày nhận phòng.</span>}
      </div>
    </form>
  )
}
