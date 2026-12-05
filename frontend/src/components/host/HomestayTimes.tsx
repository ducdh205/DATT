import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { apiFetch, errorMessage } from '../../lib/api'
import type { Homestay } from '../../lib/types'
import { Button, Input } from '../ui'

/** A homestay's standard check-in / check-out times, editable inline. */
export default function HomestayTimes({ homestay }: { homestay: Homestay }) {
  const qc = useQueryClient()
  const [checkInTime, setIn] = useState(homestay.checkInTime ?? '14:00')
  const [checkOutTime, setOut] = useState(homestay.checkOutTime ?? '12:00')
  const save = useMutation({
    mutationFn: () => apiFetch<Homestay>(`/homestays/${homestay.id}`, { method: 'PATCH', json: { checkInTime, checkOutTime } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['host'] }),
  })
  const id = `hs-${homestay.id}`

  return (
    <div className="flex flex-wrap items-end gap-3 text-sm">
      <label htmlFor={`${id}-in`} className="flex flex-col gap-1">
        <span className="text-muted">Giờ nhận phòng</span>
        <Input id={`${id}-in`} type="time" value={checkInTime} onChange={(e) => setIn(e.target.value)} className="w-32" />
      </label>
      <label htmlFor={`${id}-out`} className="flex flex-col gap-1">
        <span className="text-muted">Giờ trả phòng</span>
        <Input id={`${id}-out`} type="time" value={checkOutTime} onChange={(e) => setOut(e.target.value)} className="w-32" />
      </label>
      <Button variant="secondary" disabled={save.isPending} onClick={() => save.mutate()}>
        Lưu giờ
      </Button>
      {save.isSuccess && <span className="text-emerald-700">Đã lưu</span>}
      {save.isError && <span className="text-rose-700">{errorMessage(save.error)}</span>}
    </div>
  )
}
