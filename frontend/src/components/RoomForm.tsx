import { useState, type FormEvent, type ReactNode } from 'react'
import { AMENITY_LABELS, ROOM_TYPE_LABELS, formatVnd, roomAmenityCodes, roomTypeLabel } from '../lib/format'
import { cx } from '../lib/cx'
import type { AmenityCode, Room } from '../lib/types'
import { isChanged, useUnsavedWarning } from '../lib/useUnsavedWarning'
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


/** "600.000đ" under a price box, so a big number is easy to check before saving. */
const priceHint = (v: string) => (v && Number(v) > 0 ? `= ${formatVnd(Number(v))}` : undefined)

/** Phòng đã lưu, ở dạng các ô nhập; chưa có phòng thì là form trống. */
function toForm(room?: Room) {
  return {
    name: room?.name ?? '',
    roomType: room?.roomType ?? 'double',
    capacity: String(room?.capacity ?? 2),
    pricePerNight: room ? String(Number(room.pricePerNight)) : '',
    weekendPrice: room?.weekendPrice != null ? String(Number(room.weekendPrice)) : '',
    areaM2: room?.areaM2 != null ? String(Number(room.areaM2)) : '',
    description: room?.description ?? '',
    status: room?.status ?? 'active',
  }
}

/** Những gì sẽ gửi lên máy chủ. */
function toInput(form: ReturnType<typeof toForm>, amenities: AmenityCode[]): RoomInput {
  return {
    name: form.name.trim(),
    roomType: form.roomType,
    capacity: Number(form.capacity),
    pricePerNight: Number(form.pricePerNight),
    weekendPrice: form.weekendPrice ? Number(form.weekendPrice) : null,
    areaM2: form.areaM2 ? Number(form.areaM2) : null,
    description: form.description.trim(),
    status: form.status,
    amenityCodes: [...amenities].sort(),
  }
}

type Props = {
  room?: Room
  busy: boolean
  onSubmit: (input: RoomInput) => void
  onCancel: () => void
  /** Ô nhập thêm ở đầu form, ví dụ chọn homestay cho phòng mới. */
  children?: ReactNode
}

export default function RoomForm({ room, busy, onSubmit, onCancel, children }: Props) {
  const [f, setF] = useState(() => toForm(room))
  const [amenities, setAmenities] = useState<AmenityCode[]>(roomAmenityCodes(room))
  useUnsavedWarning(isChanged(toInput(toForm(room), roomAmenityCodes(room)), toInput(f, amenities)))
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((p) => ({ ...p, [k]: e.target.value }))
  const toggle = (c: AmenityCode) => setAmenities((cur) => (cur.includes(c) ? cur.filter((x) => x !== c) : [...cur, c]))

  function submit(e: FormEvent) {
    e.preventDefault()
    onSubmit(toInput(f, amenities))
  }

  const saveLabel = room ? 'Lưu thay đổi' : 'Thêm phòng'

  return (
    <form onSubmit={submit} aria-label={room ? `Sửa ${room.name}` : 'Thêm phòng'} className="space-y-3">
      {children}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div className="col-span-2 sm:col-span-1">
          <Field label="Tên phòng">
            <Input required maxLength={191} value={f.name} onChange={set('name')} />
          </Field>
        </div>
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
          <Input type="number" required min={1000} step={1000} value={f.pricePerNight} onChange={set('pricePerNight')} />
        </Field>
        <Field label="Giá cuối tuần (đ)" hint={priceHint(f.weekendPrice) ?? 'Để trống nếu như ngày thường'}>
          <Input type="number" min={1000} step={1000} value={f.weekendPrice} onChange={set('weekendPrice')} />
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
          {busy ? 'Đang lưu…' : saveLabel}
        </Button>
        <Button type="button" variant="secondary" onClick={onCancel}>
          Hủy
        </Button>
      </div>
    </form>
  )
}
