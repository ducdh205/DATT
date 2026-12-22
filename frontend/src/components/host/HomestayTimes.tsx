import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { apiFetch, errorMessage } from '../../lib/api'
import { queryKeys } from '../../lib/queryKeys'
import type { Homestay } from '../../lib/types'
import { Button } from '../ui'
import TimeSelect from './TimeSelect'

type TimeFieldProps = { label: string; kind: 'checkIn' | 'checkOut'; value: string; onChange: (v: string) => void }

function TimeField({ label, ...select }: TimeFieldProps) {
  return (
    <label className="flex items-center gap-2">
      <span className="text-muted">{label}</span>
      <TimeSelect {...select} className="w-24" />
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
      <TimeField label="Nhận" kind="checkIn" value={checkInTime} onChange={setIn} />
      <TimeField label="Trả" kind="checkOut" value={checkOutTime} onChange={setOut} />
    </div>
  )
}
