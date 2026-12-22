import { useState, type FormEvent } from 'react'
import { POLICY_LABELS, PROVINCES } from '../../lib/format'
import type { Homestay } from '../../lib/types'
import { isChanged, useUnsavedWarning } from '../../lib/useUnsavedWarning'
import { Button, Field, Input, Select, Textarea } from '../ui'
import TimeSelect from './TimeSelect'

export type HomestayInput = {
  name: string
  province: string
  district: string | null
  address: string
  description: string
  houseRules: string
  cancellationPolicy: Homestay['cancellationPolicy']
  checkInTime: string
  checkOutTime: string
}

type Props = {
  homestay?: Homestay
  saveLabel: string
  busy: boolean
  onSubmit: (input: HomestayInput) => void
  onCancel: () => void
}

/** Homestay đã lưu, ở dạng các ô nhập; chưa có homestay thì là form trống. */
function toForm(homestay?: Homestay) {
  return {
    name: homestay?.name ?? '',
    province: homestay?.province ?? '',
    district: homestay?.district ?? '',
    address: homestay?.address ?? '',
    description: homestay?.description ?? '',
    houseRules: homestay?.houseRules ?? '',
    cancellationPolicy: homestay?.cancellationPolicy ?? 'moderate',
    checkInTime: homestay?.checkInTime ?? '14:00',
    checkOutTime: homestay?.checkOutTime ?? '12:00',
  }
}

/** Những gì sẽ gửi lên máy chủ. */
function toInput(form: ReturnType<typeof toForm>): HomestayInput {
  return {
    ...form,
    name: form.name.trim(),
    district: form.district.trim() || null,
    address: form.address.trim(),
    description: form.description.trim(),
    houseRules: form.houseRules.trim(),
  }
}

/** Thông tin chung của homestay. Phòng, giá và ảnh nằm ở trang phòng. */
export default function HomestayForm({ homestay, saveLabel, busy, onSubmit, onCancel }: Props) {
  const [form, setForm] = useState(() => toForm(homestay))
  useUnsavedWarning(isChanged(toInput(toForm(homestay)), toInput(form)))
  const set = (name: keyof typeof form) => (value: string) => setForm((old) => ({ ...old, [name]: value }))
  // Homestay cũ có thể ở tỉnh ngoài danh sách: vẫn phải hiện đúng tỉnh đó.
  const provinces = [...new Set([...PROVINCES, form.province])].filter(Boolean)

  function submit(e: FormEvent) {
    e.preventDefault()
    onSubmit(toInput(form))
  }

  return (
    <form onSubmit={submit} aria-label="Thông tin homestay" className="space-y-4">
      <Field label="Tên homestay">
        <Input required maxLength={255} value={form.name} onChange={(e) => set('name')(e.target.value)} />
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Tỉnh / điểm đến">
          <Select required value={form.province} onChange={(e) => set('province')(e.target.value)}>
            <option value="">Chọn điểm đến</option>
            {provinces.map((province) => (
              <option key={province}>{province}</option>
            ))}
          </Select>
        </Field>
        <Field label="Quận / huyện (không bắt buộc)">
          <Input maxLength={100} value={form.district} onChange={(e) => set('district')(e.target.value)} />
        </Field>
      </div>
      <Field label="Địa chỉ">
        <Input required maxLength={512} value={form.address} onChange={(e) => set('address')(e.target.value)} />
      </Field>
      <Field label="Giới thiệu">
        <Textarea required rows={5} maxLength={20000} value={form.description} onChange={(e) => set('description')(e.target.value)} />
      </Field>
      <Field label="Nội quy">
        <Textarea required rows={4} maxLength={20000} value={form.houseRules} onChange={(e) => set('houseRules')(e.target.value)} />
      </Field>
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_8rem_8rem]">
        <Field label="Chính sách hủy">
          <Select value={form.cancellationPolicy} onChange={(e) => set('cancellationPolicy')(e.target.value)}>
            {Object.entries(POLICY_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Nhận phòng từ">
          <TimeSelect kind="checkIn" value={form.checkInTime} onChange={set('checkInTime')} />
        </Field>
        <Field label="Trả phòng trước">
          <TimeSelect kind="checkOut" value={form.checkOutTime} onChange={set('checkOutTime')} />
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
