import { useMutation } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { apiFetch, errorMessage } from '../../lib/api'
import { addDays, formatVnd, nightsBetween, todayVn } from '../../lib/format'
import { MAX_NIGHTS, stayProblem } from '../../lib/stay'
import { useAvailability } from '../../lib/useAvailability'
import { Alert, Button, DateInput, Field, Select } from '../ui'
import type { MyBooking } from './myBooking'

/** Câu báo kết quả: server có thể đã đổi đơn ngay, hoặc mới gửi yêu cầu cho chủ nhà. */
function doneMessage(saved: MyBooking, datesChanged: boolean): string {
  if (saved.dateChangeRequest) return 'Đã gửi yêu cầu đổi ngày. Đơn giữ ngày cũ cho tới khi chủ nhà đồng ý.'
  if (datesChanged) return 'Đã đổi ngày, chờ chủ nhà xác nhận'
  return 'Đã cập nhật số khách'
}

/** Sửa ngày và số khách của một đơn, xem trước giá mới. */
export default function EditStayForm({ booking, onDone, onClose }: { booking: MyBooking; onDone: (message: string) => void; onClose: () => void }) {
  const [checkIn, setCheckIn] = useState(booking.checkIn)
  const [checkOut, setCheckOut] = useState(booking.checkOut)
  const [guests, setGuests] = useState(booking.numGuests)
  const capacity = booking.room?.capacity ?? booking.numGuests
  const datesChanged = checkIn !== booking.checkIn || checkOut !== booking.checkOut
  // Chủ nhà đã nhận đơn với ngày cũ, nên ngày mới phải được chủ nhà đồng ý.
  const isRequest = datesChanged && booking.status === 'confirmed'
  const nights = nightsBetween(checkIn, checkOut)
  const validDates = stayProblem(checkIn, checkOut) === null

  const quote = useAvailability(booking.roomId, checkIn, checkOut, booking.id)
  const taken = datesChanged && quote.data?.data.available === false
  const takenReason = quote.data?.data.closedByHost ? 'Chủ nhà không nhận khách những ngày này' : 'Phòng đã có người đặt trong khoảng ngày này'
  const save = useMutation({
    mutationFn: () => apiFetch<MyBooking>(`/bookings/${booking.id}`, { method: 'PATCH', json: { checkIn, checkOut, numGuests: guests } }),
    onSuccess: ({ data }) => onDone(doneMessage(data, datesChanged)),
  })

  const saveLabel = isRequest ? 'Gửi yêu cầu đổi ngày' : 'Lưu thay đổi'

  /** Ngày nhận vượt qua ngày trả thì dời cả ngày trả, giữ nguyên số đêm. */
  function changeCheckIn(next: string) {
    if (!next) return
    if (next >= checkOut) setCheckOut(addDays(next, Math.max(1, nights)))
    setCheckIn(next)
    save.reset() // lỗi của lần lưu trước nói về ngày cũ
  }
  function changeCheckOut(next: string) {
    if (!next) return
    setCheckOut(next)
    save.reset()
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
          <DateInput aria-label="Trả phòng" required min={addDays(checkIn, 1)} max={addDays(checkIn, MAX_NIGHTS)} value={checkOut} onChange={(e) => changeCheckOut(e.target.value)} />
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
      {taken && <Alert>{takenReason}. Bạn thử ngày khác nhé.</Alert>}
      {datesChanged && validDates && !taken && quote.data && (
        <p className="flex flex-wrap items-baseline gap-x-2 text-sm text-muted">
          {`${nights} đêm`}
          <b className="text-lg text-navy-900">{formatVnd(quote.data.data.totalPrice)}</b>
          {isRequest && <span>· đơn giữ ngày cũ cho tới khi chủ nhà đồng ý</span>}
        </p>
      )}
      {save.isError && <Alert>{errorMessage(save.error)}</Alert>}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onClose}>
          Thôi
        </Button>
        <Button type="submit" disabled={save.isPending || !validDates || taken || (!datesChanged && guests === booking.numGuests)}>
          {save.isPending ? 'Đang lưu...' : saveLabel}
        </Button>
      </div>
    </form>
  )
}
