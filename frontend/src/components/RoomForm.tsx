import { useState, type FormEvent } from 'react'
import { AMENITY_LABELS } from '../lib/format'
import type { AmenityCode, Room } from '../lib/types'
import { Button, Field, Input, Select, Textarea } from './ui'

export type RoomInput = {
  name: string
  roomType: string
  capacity: number
  pricePerNight: number
  weekendPrice: number | null
  areaM2: number | null
  description: string
  status: 'active' | 'inactive'
  amenityCodes: AmenityCode[]
}

const ROOM_TYPES = ['single', 'double', 'twin', 'family', 'dorm', 'bungalow', 'villa']

function codesOf(r?: Room): AmenityCode[] {
  return (r?.amenities ?? []).map((a) => (typeof a === 'string' ? a : a.code))
}

export default function RoomForm({ room, busy, onSubmit, onCancel }: { room?: Room; busy?: boolean; onSubmit: (input: RoomInput) => void; onCancel: () => void }) {
  const [f, setF] = useState({
    name: room?.name ?? '',
    roomType: room?.roomType ?? 'double',
    capacity: String(room?.capacity ?? 2),
    pricePerNight: room ? String(Number(room.pricePerNight)) : '',
    weekendPrice: room?.weekendPrice != null ? String(Number(room.weekendPrice)) : '',
    areaM2: room?.areaM2 != null ? String(Number(room.areaM2)) : '',
    description: room?.description ?? '',
    status: room?.status ?? 'active',
  })
  const [amenities, setAmenities] = useState<AmenityCode[]>(codesOf(room))
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((p) => ({ ...p, [k]: e.target.value }))
  const toggle = (c: AmenityCode) => setAmenities((cur) => (cur.includes(c) ? cur.filter((x) => x !== c) : [...cur, c]))

  function submit(e: FormEvent) {
    e.preventDefault()
    onSubmit({
      name: f.name.trim(),
      roomType: f.roomType,
      capacity: Number(f.capacity),
      pricePerNight: Number(f.pricePerNight),
      weekendPrice: f.weekendPrice ? Number(f.weekendPrice) : null,
      areaM2: f.areaM2 ? Number(f.areaM2) : null,
      description: f.description.trim(),
      status: f.status as 'active' | 'inactive',
      amenityCodes: amenities,
    })
  }

  return (
    <form onSubmit={submit} aria-label={room ? `Sửa ${room.name}` : 'Thêm phòng'} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Tên phòng">
          <Input required maxLength={191} value={f.name} onChange={set('name')} />
        </Field>
        <Field label="Loại phòng">
          <Select value={f.roomType} onChange={set('roomType')}>
            {[...new Set([f.roomType, ...ROOM_TYPES])].map((t) => (
              <option key={t}>{t}</option>
            ))}
          </Select>
        </Field>
        <Field label="Sức chứa (khách)">
          <Input type="number" required min={1} max={50} value={f.capacity} onChange={set('capacity')} />
        </Field>
        <Field label="Giá / đêm (đ)">
          <Input type="number" required min={0} step={10000} value={f.pricePerNight} onChange={set('pricePerNight')} />
        </Field>
        <Field label="Giá cuối tuần (đ)" hint="Để trống nếu như ngày thường">
          <Input type="number" min={0} step={10000} value={f.weekendPrice} onChange={set('weekendPrice')} />
        </Field>
        <Field label="Diện tích (m²)">
          <Input type="number" min={1} step="any" value={f.areaM2} onChange={set('areaM2')} />
        </Field>
      </div>
      <Field label="Mô tả">
        <Textarea required rows={3} maxLength={10000} value={f.description} onChange={set('description')} />
      </Field>
      <fieldset>
        <legend className="mb-2 text-sm font-medium text-slate-700">Tiện ích</legend>
        <div className="flex flex-wrap gap-2">
          {(Object.keys(AMENITY_LABELS) as AmenityCode[]).map((c) => (
            <label key={c} className="flex items-center gap-1 rounded-full border border-slate-300 px-3 py-1 text-xs">
              <input type="checkbox" checked={amenities.includes(c)} onChange={() => toggle(c)} />
              {AMENITY_LABELS[c]}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="flex items-center gap-3">
        <Field label="Trạng thái">
          <Select value={f.status} onChange={set('status')}>
            <option value="active">Đang mở</option>
            <option value="inactive">Tạm ngưng</option>
          </Select>
        </Field>
      </div>
      <div className="flex gap-2">
        <Button type="submit" disabled={busy}>
          {room ? 'Lưu' : 'Thêm phòng'}
        </Button>
        <Button type="button" variant="secondary" onClick={onCancel}>
          Hủy
        </Button>
      </div>
    </form>
  )
}
