import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { apiFetch, errorMessage } from '../../lib/api'
import { queryKeys } from '../../lib/queryKeys'
import type { Homestay } from '../../lib/types'
import { Button, Select } from '../ui'

/** Every half hour, "00:00" to "23:30" (a native time box would show AM/PM in some browsers). */
const HALF_HOURS = Array.from({ length: 48 }, (_, i) => `${String(Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`)

function TimeSelect({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const options = HALF_HOURS.includes(value) ? HALF_HOURS : [value, ...HALF_HOURS]
  return (
    <label className="flex items-center gap-2">
      <span className="text-muted">{label}</span>
      <Select value={value} onChange={(e) => onChange(e.target.value)} className="w-24">
        {options.map((t) => (
          <option key={t}>{t}</option>
        ))}
      </Select>
    </label>
  )
}

/** A homestay's standard check-in / check-out times, editable inline; "Lưu" appears once something changed. */
export default function HomestayTimes({ homestay }: { homestay: Homestay }) {
  const qc = useQueryClient()
  const savedIn = homestay.checkInTime ?? '14:00'
  const savedOut = homestay.checkOutTime ?? '12:00'
  const [checkInTime, setIn] = useState(savedIn)
  const [checkOutTime, setOut] = useState(savedOut)
  const changed = checkInTime !== savedIn || checkOutTime !== savedOut
  const save = useMutation({
    mutationFn: () => apiFetch<Homestay>(`/homestays/${homestay.id}`, { method: 'PATCH', json: { checkInTime, checkOutTime } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.allHost }),
  })

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
      {changed && (
        <Button className="order-last sm:order-first" disabled={save.isPending} onClick={() => save.mutate()}>
          Lưu
        </Button>
      )}
      {!changed && save.isSuccess && <span className="order-last font-medium text-emerald-700 sm:order-first">Đã lưu</span>}
      {save.isError && <span className="text-rose-700">{errorMessage(save.error)}</span>}
      <TimeSelect label="Nhận" value={checkInTime} onChange={setIn} />
      <TimeSelect label="Trả" value={checkOutTime} onChange={setOut} />
    </div>
  )
}
