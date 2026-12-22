import { useState, type FormEvent } from 'react'
import { AMENITY_LABELS, formatVnd, roomAmenityCodes } from '../lib/format'
import { cx } from '../lib/cx'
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

/** Room types the host can pick, shown in Vietnamese (the stored code stays English). */
export const ROOM_TYPE_LABELS: Record<string, string> = {
  single: 'Phòng đơn',
  double: 'Phòng đôi',
  twin: 'Hai giường đơn',
  triple: 'Phòng ba người',
  family: 'Phòng gia đình',
  dorm: 'Phòng tập thể',
  bungalow: 'Bungalow',
  villa: 'Nguyên căn / villa',
}

export const roomTypeLabel = (t: string) => ROOM_TYPE_LABELS[t] ?? t

/** "600.000đ" under a price box, so a big number is easy to check before saving. */
const priceHint = (v: string) => (v && Number(v) > 0 ? `= ${formatVnd(Number(v))}` : undefined)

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
  const [amenities, setAmenities] = useState<AmenityCode[]>(roomAmenityCodes(room))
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
            {[...new Set([f.roomType, ...Object.keys(ROOM_TYPE_LABELS)])].map((t) => (
              <option key={t} value={t}>
                {roomTypeLabel(t)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Sức chứa (khách)">
          <Input type="number" required min={1} max={50} value={f.capacity} onChange={set('capacity')} />
        </Field>
        <Field label="Giá / đêm (đ)" hint={priceHint(f.pricePerNight)}>
          <Input type="number" required min={0} step={10000} value={f.pricePerNight} onChange={set('pricePerNight')} />
        </Field>
        <Field label="Giá cuối tuần (đ)" hint={priceHint(f.weekendPrice) ?? 'Để trống nếu như ngày thường'}>
          <Input type="number" min={0} step={10000} value={f.weekendPrice} onChange={set('weekendPrice')} />
        </Field>
        <Field label="Diện tích (m²)">
          <Input type="number" min={1} step="any" value={f.areaM2} onChange={set('areaM2')} />
        </Field>
      </div>
      <Field label="Mô tả">
        <Textarea required rows={5} maxLength={10000} value={f.description} onChange={set('description')} />
      </Field>
      <fieldset>
        <legend className="mb-2 text-sm font-medium text-ink">
          Tiện ích <span className="font-normal text-muted">· đã chọn {amenities.length}</span>
        </legend>
        <div className="flex flex-wrap gap-2">
          {(Object.keys(AMENITY_LABELS) as AmenityCode[]).map((c) => {
            const on = amenities.includes(c)
            return (
              <label
                key={c}
                className={cx(
                  'flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm transition-colors',
                  on ? 'border-navy-900 bg-mist-100 font-medium text-navy-900' : 'border-silver-200 text-muted hover:bg-mist-100',
                )}
              >
                <input type="checkbox" className="accent-navy-900" checked={on} onChange={() => toggle(c)} />
                {AMENITY_LABELS[c]}
              </label>
            )
          })}
        </div>
      </fieldset>
      <div className="flex items-center gap-3">
        <Field label="Trạng thái" hint={f.status === 'inactive' ? 'Khách sẽ không thấy và không đặt được phòng này' : undefined}>
          <Select value={f.status} onChange={set('status')}>
            <option value="active">Đang mở</option>
            <option value="inactive">Tạm ngưng</option>
          </Select>
        </Field>
      </div>
      <div className="flex gap-2">
        <Button type="submit" disabled={busy}>
          {busy ? 'Đang lưu…' : room ? 'Lưu thay đổi' : 'Thêm phòng'}
        </Button>
        <Button type="button" variant="secondary" onClick={onCancel}>
          Hủy
        </Button>
      </div>
    </form>
  )
}
