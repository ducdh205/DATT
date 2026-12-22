import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState, type ChangeEvent, type FormEvent } from 'react'
import { apiFetch, errorMessage } from '../../lib/api'
import { addDays, formatVnd, todayVn } from '../../lib/format'
import { queryKeys } from '../../lib/queryKeys'
import { checkOutFor, MAX_NIGHTS, stayProblem } from '../../lib/stay'
import type { Availability, Booking, HostRoom } from '../../lib/types'
import { useAvailability } from '../../lib/useAvailability'
import { Alert, Button, DateInput, Field, Input, Select, Textarea } from '../ui'
import RoomSelect from './RoomSelect'

type Props = { rooms: HostRoom[]; onClose: () => void; onSaved: (message: string) => void }

/** Vì sao chưa lưu được đơn với phòng và ngày này; null nếu lưu được. */
function whyNot(checkIn: string, checkOut: string, room?: Availability): string | null {
  const wrongDates = stayProblem(checkIn, checkOut)
  if (wrongDates) return wrongDates
  if (!room || room.available) return null
  if (room.closedByHost) return 'Bạn đã chặn những ngày này. Mở lại trên lịch phòng rồi mới thêm đơn được.'
  return 'Phòng đã có đơn trong khoảng ngày này.'
}

export default function AddBookingForm({ rooms, onClose, onSaved }: Props) {
  const queryClient = useQueryClient()
  const today = todayVn()
  const [roomId, setRoomId] = useState(rooms[0].id)
  const [checkIn, setCheckIn] = useState(today)
  const [checkOut, setCheckOut] = useState(addDays(today, 1))
  const [wantedGuests, setWantedGuests] = useState(1)
  const [text, setText] = useState({ guestName: '', guestPhone: '', note: '', totalPrice: '' })

  const room = rooms.find((candidate) => candidate.id === roomId) ?? rooms[0]
  const numGuests = Math.min(wantedGuests, room.capacity) // đổi sang phòng nhỏ hơn thì bớt khách
  const availability = useAvailability(roomId, checkIn, checkOut).data?.data
  const problem = whyNot(checkIn, checkOut, availability)

  const save = useMutation({
    mutationFn: () => {
      const { totalPrice, ...guest } = text
      const price = totalPrice === '' ? undefined : Number(totalPrice) // bỏ trống: server tính theo giá phòng
      return apiFetch<Booking>('/host/bookings', { method: 'POST', json: { roomId, checkIn, checkOut, numGuests, ...guest, totalPrice: price } })
    },
    onSuccess: ({ data }) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.allAvailability(roomId) })
      queryClient.invalidateQueries({ queryKey: queryKeys.allHost })
      onSaved(`Đã thêm đơn ${data.code} của ${text.guestName.trim()}.`)
    },
  })

  const type = (field: keyof typeof text) => (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setText({ ...text, [field]: event.target.value })

  function changeCheckIn(day: string) {
    setCheckIn(day)
    setCheckOut(checkOutFor(day, checkOut))
  }
  function submit(event: FormEvent) {
    event.preventDefault()
    save.mutate()
  }

  return (
    <form onSubmit={submit} className="space-y-3 text-sm">
      <div className="grid gap-3 min-[400px]:grid-cols-2">
        <Field label="Tên khách">
          <Input autoFocus required maxLength={100} value={text.guestName} onChange={type('guestName')} />
        </Field>
        <Field label="Số điện thoại (nếu có)">
          <Input type="tel" value={text.guestPhone} onChange={type('guestPhone')} />
        </Field>
      </div>
      <Field label="Phòng">
        <RoomSelect rooms={rooms} roomId={roomId} onChange={setRoomId} />
      </Field>
      <div className="grid gap-3 min-[400px]:grid-cols-2">
        <Field label="Nhận phòng">
          <DateInput aria-label="Nhận phòng" required min={today} value={checkIn} onChange={(event) => changeCheckIn(event.target.value)} />
        </Field>
        <Field label="Trả phòng">
          <DateInput aria-label="Trả phòng" required min={addDays(checkIn || today, 1)} max={addDays(checkIn || today, MAX_NIGHTS)} value={checkOut} onChange={(event) => setCheckOut(event.target.value)} />
        </Field>
      </div>
      {problem && <Alert>{problem}</Alert>}
      <div className="grid gap-3 min-[400px]:grid-cols-2">
        <Field label="Số khách">
          <Select value={numGuests} onChange={(event) => setWantedGuests(Number(event.target.value))}>
            {Array.from({ length: room.capacity }, (_, index) => (
              <option key={index} value={index + 1}>{`${index + 1} khách`}</option>
            ))}
          </Select>
        </Field>
        <Field label="Tổng tiền (đ)" hint={availability && `Giá phòng ${formatVnd(availability.totalPrice)}, bỏ trống để dùng giá này`}>
          <Input type="number" min={0} step={1000} value={text.totalPrice} onChange={type('totalPrice')} />
        </Field>
      </div>
      <Field label="Ghi chú">
        <Textarea rows={2} maxLength={1000} value={text.note} onChange={type('note')} />
      </Field>
      {save.isError && <Alert>{errorMessage(save.error)}</Alert>}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="secondary" onClick={onClose}>
          Quay lại
        </Button>
        <Button type="submit" disabled={save.isPending || problem !== null}>
          Lưu đơn
        </Button>
      </div>
    </form>
  )
}
