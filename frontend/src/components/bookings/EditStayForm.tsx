import { useMutation, useQuery } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { apiFetch, errorMessage } from '../../lib/api'
import { addDays, formatVnd, nightsBetween, todayVn } from '../../lib/format'
import { MAX_NIGHTS } from '../../lib/stay'
import type { Availability } from '../../lib/types'
import { Alert, Button, DateInput, Field, Select } from '../ui'
import type { MyBooking } from './stay'

/** New dates / guests for a booking, with the new price before saving. */
export default function EditStayForm({ booking, onDone, onClose }: { booking: MyBooking; onDone: (needsConfirm: boolean) => void; onClose: () => void }) {
  const [checkIn, setCheckIn] = useState(booking.checkIn)
  const [checkOut, setCheckOut] = useState(booking.checkOut)
  const [guests, setGuests] = useState(booking.numGuests)
  const capacity = booking.room?.capacity ?? booking.numGuests
  const datesChanged = checkIn !== booking.checkIn || checkOut !== booking.checkOut
  const nights = nightsBetween(checkIn, checkOut)
  const validDates = checkIn >= todayVn() && nights >= 1 && nights <= MAX_NIGHTS

  // Only the price is used: `available` counts this booking itself as a clash, so the server decides on save.
  const quote = useQuery({
    queryKey: ['availability', booking.roomId, checkIn, checkOut],
    queryFn: () => apiFetch<Availability>(`/rooms/${booking.roomId}/availability?checkIn=${checkIn}&checkOut=${checkOut}`),
    enabled: datesChanged && validDates,
  })
  const save = useMutation({
    mutationFn: () => apiFetch(`/bookings/${booking.id}`, { method: 'PATCH', json: { checkIn, checkOut, numGuests: guests } }),
    onSuccess: () => onDone(datesChanged),
  })

  /** A later check-in moves the check-out along, keeping the number of nights. */
  function changeCheckIn(next: string) {
    if (!next) return
    if (next >= checkOut) setCheckOut(addDays(next, Math.max(1, nights)))
    setCheckIn(next)
  }
  function submit(e: FormEvent) {
    e.preventDefault()
    save.mutate()
  }

  return (
    <form onSubmit={submit} aria-label="Sửa đơn" className="space-y-3 border-t border-line bg-mist-100/50 p-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Field label="Nhận phòng">
          <DateInput aria-label="Nhận phòng" required min={todayVn()} value={checkIn} onChange={(e) => changeCheckIn(e.target.value)} />
        </Field>
        <Field label="Trả phòng">
          <DateInput aria-label="Trả phòng" required min={addDays(checkIn, 1)} max={addDays(checkIn, MAX_NIGHTS)} value={checkOut} onChange={(e) => e.target.value && setCheckOut(e.target.value)} />
        </Field>
        <div className="max-sm:col-span-2">
          <Field label="Số khách">
            <Select value={guests} onChange={(e) => setGuests(Number(e.target.value))}>
              {Array.from({ length: capacity }, (_, i) => (
                <option key={i} value={i + 1}>{`${i + 1} khách`}</option>
              ))}
            </Select>
          </Field>
        </div>
      </div>
      {!validDates && <Alert>{`Chọn từ 1 đến ${MAX_NIGHTS} đêm, bắt đầu từ hôm nay.`}</Alert>}
      {datesChanged && validDates && quote.data && (
        <p className="flex flex-wrap items-baseline gap-x-2 text-sm text-muted">
          {`${nights} đêm`}
          <b className="text-lg text-navy-900">{formatVnd(quote.data.data.totalPrice)}</b>
          {booking.status === 'confirmed' && <span>· chủ nhà sẽ xác nhận lại</span>}
        </p>
      )}
      {save.isError && <Alert>{errorMessage(save.error)}</Alert>}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onClose}>
          Thôi
        </Button>
        <Button type="submit" disabled={save.isPending || !validDates || (!datesChanged && guests === booking.numGuests)}>
          {save.isPending ? 'Đang lưu...' : 'Lưu thay đổi'}
        </Button>
      </div>
    </form>
  )
}
