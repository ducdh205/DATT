import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { apiFetch, errorMessage } from '../../lib/api'
import { addDays, formatDate, formatPeriod, nightsBetween, todayVn } from '../../lib/format'
import { queryKeys } from '../../lib/queryKeys'
import type { RoomBlock } from '../../lib/types'
import { Dialog } from '../admin/Dialog'
import { Alert, Button, DateInput, Field, Input } from '../ui'
import type { CalendarRoom } from './calendarRooms'
import RoomSelect from './RoomSelect'

type DialogProps = { onClose: () => void; onDone: (message: string) => void }

/** Chủ nhà chọn phòng và những đêm không nhận khách. */
export function BlockDaysDialog({ rooms, onClose, onDone }: DialogProps & { rooms: CalendarRoom[] }) {
  const queryClient = useQueryClient()
  const today = todayVn()
  const [roomId, setRoomId] = useState(rooms[0].id)
  const [from, setFrom] = useState(today)
  const [to, setTo] = useState(today)
  const [reason, setReason] = useState('')
  const nights = nightsBetween(from, addDays(to, 1))
  const room = rooms.find((candidate) => candidate.id === roomId)

  const save = useMutation({
    mutationFn: () => apiFetch<RoomBlock>(`/rooms/${roomId}/blocks`, { method: 'POST', json: { from, to, reason: reason.trim() } }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.allAvailability(roomId) })
      onDone(`Đã chặn ${room?.name}, ${formatPeriod({ from, to })}.`)
      return queryClient.invalidateQueries({ queryKey: queryKeys.allHost })
    },
  })
  const submit = (event: FormEvent) => {
    event.preventDefault()
    save.mutate()
  }
  const changeFrom = (day: string) => {
    setFrom(day)
    if (to < day) setTo(day)
  }

  return (
    <Dialog title="Chặn ngày" onClose={onClose}>
      <form onSubmit={submit} className="space-y-3 text-sm">
        <p className="text-muted">Khách không tìm thấy và không đặt được phòng trong những đêm này.</p>
        <Field label="Phòng">
          <RoomSelect rooms={rooms} roomId={roomId} onChange={setRoomId} />
        </Field>
        <div className="grid gap-3 min-[400px]:grid-cols-2">
          <Field label="Từ đêm">
            <DateInput aria-label="Từ đêm" required min={today} value={from} onChange={(event) => changeFrom(event.target.value)} />
          </Field>
          <Field label="Đến hết đêm">
            <DateInput aria-label="Đến hết đêm" required min={from} value={to} onChange={(event) => setTo(event.target.value)} />
          </Field>
        </div>
        <Field label="Lý do (chỉ bạn thấy)">
          <Input maxLength={200} placeholder="Ví dụ: sửa mái, gia đình ở" value={reason} onChange={(event) => setReason(event.target.value)} />
        </Field>
        {save.isError && <Alert>{errorMessage(save.error)}</Alert>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Quay lại
          </Button>
          <Button type="submit" disabled={save.isPending || !(nights > 0)}>
            {nights > 0 ? `Chặn ${nights} đêm` : 'Chặn'}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}

/** Mở lại những ngày đã chặn. */
export function UnblockDialog({ room, block, onClose, onDone }: DialogProps & { room: CalendarRoom; block: RoomBlock }) {
  const queryClient = useQueryClient()
  const open = useMutation({
    mutationFn: () => apiFetch(`/rooms/${room.id}/blocks/${block.id}`, { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.allAvailability(room.id) })
      onDone(`Đã mở lại ${room.name}, ${formatPeriod(block)}.`)
      return queryClient.invalidateQueries({ queryKey: queryKeys.allHost })
    },
  })
  return (
    <Dialog title="Những ngày đã chặn" onClose={onClose}>
      <div className="space-y-3 text-sm">
        <div className="rounded-xl bg-canvas p-3 text-muted">
          <p className="font-semibold text-ink">{room.name}</p>
          <p>
            Từ đêm {formatDate(block.from)} đến hết đêm {formatDate(block.to)}
          </p>
          {block.reason && <p>Lý do: {block.reason}</p>}
        </div>
        <p>Mở lại thì khách đặt được phòng những ngày này.</p>
        {open.isError && <Alert>{errorMessage(open.error)}</Alert>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Giữ nguyên
          </Button>
          <Button disabled={open.isPending} onClick={() => open.mutate()}>
            Mở lại
          </Button>
        </div>
      </div>
    </Dialog>
  )
}
